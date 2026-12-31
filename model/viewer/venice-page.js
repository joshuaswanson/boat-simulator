import * as THREE from 'three'
import { sail } from './inland.js'
import { level } from './level.js'
import { WIND } from './sea.js'
import { createGlow } from './glow.js'
import { CROWN, QUAY, SUNWARD, TILE, awayFrom, bankAt, crossesQuays, daylightAt, drawnBankAt, fromBox, fromHouses, fromLand, lanes, nearest, plan, roomFor, solidOf, bars } from './venice-land.js'
import { shadeByTown } from './venice-shade.js'
import { cutaway } from './venice-skin.js'
import { createVenice } from './venice.js'
import { createStreets } from './venice-sounds.js'
import { createCrashes } from './venice-crash.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, FINE = matchMedia('(pointer: coarse)').matches ? 2048 : 4096
const away = new THREE.Vector2(), step = new THREE.Vector3(), offset = new THREE.Vector3(), offsetOf = new THREE.Vector2()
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

const UP = new THREE.Vector3(0, 1, 0), ROOFS = 15, DECK = CROWN + 0.4, OVER = DECK + 1.8, UNDER = CROWN - 0.65
const LOOKS_AHEAD = [0, 0.7, 1.4], LOOKS_ASIDE = [-0.09, 0, 0.09], DRAWS_IN = 4, LETS_OUT = 1.2, STEERS = 4.5, BRIDGE_FELT = 8, LEAPT = 12
/** something eased towards where it should be, without ever a jolt */
class Eased {
  constructor(value) { this.reset(value) }
  reset(value) { Object.assign(this, { value, speed: 0 }) }
  to(wanted, quickness, dt) {
    const off = this.value - wanted, pull = (this.speed + quickness * off) * dt, fades = Math.exp(-quickness * dt)
    this.speed = (this.speed - quickness * pull) * fades
    return this.value = wanted + (off + pull) * fades
  }
}
/** The camera keeps to the side it was put on. Where walls stand in its way it glides nearer in good time, but never into the boat: what then still hides her is left out of the picture. Bridges it glides beneath, or over if it was high up already. */
let followed = null
function clearView(camera, here) {
  followed = camera
  const share = new Eased(1), aside = [0, 1, 2].map(() => new Eased(0)), hidden = new Eased(0), was = new THREE.Vector2(Infinity, 0), going = new THREE.Vector2(), turned = new THREE.Vector3(), goesOver = new Map()
  const clearTo = (target, long, a, ahead) => {
    turned.copy(step).applyAxisAngle(UP, a)
    const strides = Math.ceil(long / 0.4), x = here.x + target.x + going.x * ahead, z = here.y + target.z + going.y * ahead
    for (let k = 1; k <= strides; k++) {
      const t = k / strides
      if (target.y + step.y * t + level.value <= ROOFS && fromHouses(x + turned.x * t, z + turned.z * t) <= 0.5) return Math.max((k - 1.5) / strides, 0)
    }
    return 1
  }
  function passBridges(dt, leapt) {
    let x = 0, y = 0, z = 0
    plan.bridges.forEach((bridge, k) => {
      const { nx, nz, span, wide } = bridge, dx = nearest(here.x + camera.position.x - bridge.x), dz = nearest(here.y + camera.position.z - bridge.z), off = dx * nx + dz * nz
      const near = 1 - smoothstep(Math.max(Math.abs(dz * nx - dx * nz) - wide / 2, 0), 0.5, BRIDGE_FELT), beside = 1 - smoothstep(Math.abs(off) - span / 2, 0, 3), felt = near * beside, high = camera.position.y + level.value
      if (!felt) return void goesOver.delete(k)
      if (!goesOver.has(k)) goesOver.set(k, high > DECK + 1.2)
      if (goesOver.get(k)) return void (y += felt * Math.max(OVER - high, 0))
      const across = Math.min(Math.abs(off), span / 2 - 0.9), back = (across - Math.abs(off)) * Math.sign(off)
      x += felt * back * nx
      z += felt * back * nz
      y += felt * Math.min(UNDER - 0.16 * across - high, 0)
    })
    ;[x, y, z].forEach((wanted, i) => leapt ? aside[i].reset(wanted) : aside[i].to(wanted, STEERS, dt))
    camera.position.x += aside[0].value
    camera.position.y += aside[1].value
    camera.position.z += aside[2].value
  }
  return {
    before() { camera.position.sub(offset) },
    after(dt, target, { length, broad, dives }, heading) {
      offset.copy(camera.position)
      step.subVectors(camera.position, target)
      const leapt = was.distanceTo(here) > LEAPT, long = step.length(), bearing = Math.atan2(-step.z, step.x) - heading
      if (leapt) going.set(0, 0)
      else going.lerp(offsetOf.subVectors(here, was).divideScalar(dt), 1 - Math.exp(-2 * dt))
      was.copy(here)
      let free = 1
      for (const ahead of LOOKS_AHEAD) for (const a of LOOKS_ASIDE) free = Math.min(free, clearTo(target, long, a, ahead))
      const nearest_ = Math.min((0.5 * length * Math.abs(Math.cos(bearing)) + broad * Math.abs(Math.sin(bearing)) + 2.2) / long, 1), wanted = Math.max(free, nearest_)
      if (leapt) share.reset(wanted)
      else share.to(wanted, wanted < share.value ? DRAWS_IN : LETS_OUT, dt)
      hidden.to(clearTo(target, long, 0, 0) < share.value - 0.02 ? 1 : 0, 7, dt)
      cutaway.set(hidden.value, long * share.value, 0.5 * length + 1.5)
      camera.position.copy(target).addScaledVector(step, share.value)
      passBridges(dt, leapt)
      if (!dives) camera.position.y = Math.max(camera.position.y, 0.3)
      offset.subVectors(camera.position, offset)
    },
  }
}

let crashes = null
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
  beware, breeze, obstruct, clearView, roomBeside: fromLand,
  struck: blow => crashes?.struck(blow),
  worsen: (dt, name, vessel) => crashes?.worsen(dt, name, vessel),
  mended: shape => crashes?.mended(shape),
  async build({ renderer, scene, sound, spray, drift }) {
    const venice = await createVenice({ renderer, scene, fine: FINE, spray, drift }), glow = createGlow(renderer, { above: 1.25, strength: 0.22 }), streets = createStreets(sound), { tower } = plan
    crashes = createCrashes({ ruins: venice.ruins, adrift: venice.adrift, sound })
    return Object.assign(venice, {
      crashes,
      draw(eye) {
        cutaway.shown = eye === followed
        renderer.render(scene, eye)
        cutaway.shown = false
        glow()
      },
      listen(dt, hush, here) {
        const far = Math.hypot(nearest(tower.x - here.x), nearest(tower.z - here.y))
        streets(dt, hush, { narrow: 1 - smoothstep(daylightAt(here.x, here.y).sky, 0.35, 0.85), near: 1 - smoothstep(far, 20, 260) })
      },
    })
  },
})
