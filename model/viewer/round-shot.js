import * as THREE from 'three'
import { createFlying } from './flying-masonry.js'

const { clamp } = THREE.MathUtils, { PI, cos, sin, random } = Math
const KILOS = { ball: 14.5, shell: 390 }, SPEED_OF_SOUND = 343, NOWHERE = new THREE.Vector2()

/** kilojoules a shot carries */
export const energyOf = (speed, big) => 0.0005 * (big ? KILOS.shell : KILOS.ball) * speed.lengthSq()
export const tonnesOf = big => (big ? KILOS.shell : KILOS.ball) / 1000

/** the blow of a shot as the crashes reckon theirs: how hard it came at a face looking along (nx, nz), and how fast it was going along that face */
export function blowFrom(speed, at, { x: nx, z: nz }, here, hit) {
  const pace = Math.hypot(speed.x, speed.z) || 1, goes = speed.x / pace * nz - speed.z / pace * nx
  return { here, x: at.x, z: at.z, dx: at.x - here.x, dz: at.z - here.y, nx, nz, hit, slide: 0.4 * hit * goes }
}

export const heard = (sound, at, here, loud) => {
  const far = Math.hypot(at.x - here.x, at.z - here.y)
  sound.crack(clamp(loud * 60 / Math.max(far, 30), 0.05, 1), far / SPEED_OF_SOUND)
}

/** what is solid first along the way from `from` to `to`, found in steps and then narrowed down; `solid(x, y, z)` tells */
export function firstWithin(from, to, solid, out, step = 0.3) {
  const many = Math.max(Math.ceil(from.distanceTo(to) / step), 1), within = t => solid(...out.lerpVectors(from, to, t))
  if (within(0)) return null
  for (let k = 1; k <= many; k++) {
    if (!within(k / many)) continue
    let clear = (k - 1) / many, met = k / many
    for (let i = 0; i < 6; i++) { const t = (clear + met) / 2; if (within(t)) met = t; else clear = t }
    out.lerpVectors(from, to, clear)
    return clear
  }
  return null
}

/** Earth or rock thrown up where a shot has struck. `zero(x)` is how high the middle of the scene lies on the land there, and nothing is made until the first shot. */
export function createClods({ scene, spray, drift, water = { ripples: { plop() {} } }, restsAt, surface, tile, zero, hue, dust }) {
  let group = null, flying = null
  const make = () => {
    group = new THREE.Group()
    scene.add(group)
    flying = createFlying({ land: group, material: new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...hue), roughness: 1, flatShading: true }), spray, drift, water, restsAt, tile, surface, dust })
  }
  return {
    /** `way` is where most of it goes, `many` pieces at about `pace` */
    throwUp({ x, y, z }, way, { many, pace, wide = 0.3, lumps = 0.3, thick = 0.5 }) {
      if (!flying) make()
      const { throwOut, puff, LOOSE, CLUMP, BLOCK } = flying
      for (let k = 0; k < many; k++) {
        const a = 2 * PI * random(), off = 0.55 * random(), fast = pace * (0.15 + 0.85 * random() ** 1.6), size = random()
        throwOut(size < lumps * 0.4 ? BLOCK : size < lumps ? CLUMP : LOOSE, x + wide * cos(a) * random(), y + 0.1, z + wide * sin(a) * random(), fast * (way.x + off * cos(a)), fast * (way.y + 0.25 * random()), fast * (way.z + off * sin(a)))
      }
      for (let k = 0; k < 5 + many / 6; k++) puff(x + wide * (random() - 0.5), y + 0.2 + 0.5 * random(), z + wide * (random() - 0.5), 0.35 + 1.4 * wide * random(), 0.25 * pace, thick, 0.3 * pace * way.x, 0.3 * pace * way.z)
    },
    update(dt, here) {
      if (!flying) return
      group.position.set(-here.x, -zero(here.x), -here.y)
      flying.fly(dt, here, NOWHERE)
    },
  }
}
