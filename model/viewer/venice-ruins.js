import * as THREE from 'three'
import { behind } from './broken-wall.js'
import { createFlying } from './flying-masonry.js'
import { level } from './level.js'
import { Pile } from './masonry.js'
import { pour } from './venice-parts.js'
import { BITES, bites } from './venice-skin.js'
import { brokenEnds } from './venice-stonework.js'
import { houseAt } from './venice-sight.js'
import { QUAY, SPRINGS, TILE, carve, fromHouses, fromLand, nearest } from './venice-land.js'

const { max, min, hypot, random } = Math
const COPIES = [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => [i * TILE, j * TILE])), wrapped = v => v - TILE * Math.floor(v / TILE)

/** The town as crashes have left it, and what flies about while they happen. `here` is where the boat is; she stays at the middle of the scene. */
export function createRuins({ land, material, spray, drift, water }) {
  const made = []

  function lay(pile) {
    const geometry = pile.geometry(), meshes = COPIES.map(([x, z]) => {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(x, 0, z)
      mesh.receiveShadow = true
      land.add(mesh)
      return mesh
    })
    return () => { geometry.dispose(); meshes.forEach(mesh => mesh.removeFromParent()) }
  }

  const { burst, puff, throwOut, CLUMP, LOOSE, BLOCK, STICK, fly } = createFlying({ land, material, spray, drift, water, restsAt: (x, z) => fromLand(x, z) < 0 ? QUAY : null, tile: TILE })

  /** how far the building goes on in a direction from a place within it */
  function within(x, z, dx, dz, most) {
    let far = 0.4
    while (far < most && fromHouses(x + dx * (far + 0.3), z + dz * (far + 0.3)) < -0.05) far += 0.3
    return far
  }

  return {
    burst, puff, throwOut, STICK, fell: false,
    get room() { return made.length < BITES },
    /** Breaks a hole of radius `r`, drawn out `long` and `high` times that, in a wall or quay that looks along (nx, nz); a blow beside an old hole widens it. */
    breach({ x, y, z, nx, nz, r, long = 1, high = 1, house, pierced }) {
      const old = made.find(one_ => one_.house === house && hypot(nearest(one_.x - x), one_.y - y, nearest(one_.z - z)) < 0.75 * one_.r + 0.2)
      if (!old && made.length >= BITES) return null
      const k = old ? made.indexOf(old) : made.length, hole = old ?? { x: wrapped(x), y, z: wrapped(z), nx, nz, long, high, r: 0, house, seed: random(), clear() {} }
      hole.r = min(old ? Math.cbrt(old.r ** 3 + r ** 3) + 0.05 : r, house ? 4.6 : 2.6)
      if (old) for (const [side, one_] of [['long', long], ['high', high]]) old[side] += (one_ - old[side]) * r ** 3 / (old.r ** 3 + 1e-3)
      if (!old) {
        const ix = x - 0.8 * nx, iz = z - 0.8 * nz
        hole.wide = house ? min(within(ix, iz, nz, -nx, 5.6), within(ix, iz, -nz, nx, 5.6)) : 0
        hole.deep = house ? 0.8 + within(ix, iz, -nx, -nz, 4.5) : 0
        hole.whose = house ? houseAt(hole.x, hole.z) : 0
        made.push(hole)
      }
      hole.clear()
      const own = behind({ ...hole, foot: QUAY, wide: min(hole.wide, 1.3 * hole.r * hole.long + 0.5) }), pile = new Pile()
      pour(pile, own, ([s, up, out]) => [hole.x + s * hole.nz + out * hole.nx, up, hole.z - s * hole.nx + out * hole.nz])
      hole.clear = lay(pile)
      bites.uBites.value[k].set(hole.x, hole.y, hole.z, hole.r)
      bites.uBitten.value = made.length
      bites.uDrawnOut.value[k].set(hole.nx, hole.nz, hole.long, hole.high)
      if (!pierced) carve(hole)
      return hole
    },
    /** splinters and planks out of a wooden boat */
    splinter({ x, z, nx, nz, hit, slide }, many) {
      for (let k = 0; k < many; k++) {
        const kick = hit * (0.15 + 0.5 * random()), along = 0.5 * slide * random() + 0.3 * hit * (random() - 0.5)
        throwOut(STICK, x + 0.5 * (random() - 0.5), level.value + 0.3 + 0.3 * random(), z + 0.5 * (random() - 0.5), -nx * kick + nz * along, 0.6 + 0.4 * hit * random(), -nz * kick - nx * along)
      }
    },
    /** Knocks the face off thick masonry without breaking through it. */
    chip({ x, y, z, nx, nz, r, long, high }) {
      if (made.length >= BITES) return
      const k = made.push({ x: wrapped(x), y, z: wrapped(z), r, house: null }) - 1
      bites.uBites.value[k].set(made[k].x, y, made[k].z, -r)
      bites.uDrawnOut.value[k].set(nx, nz, long, high)
      bites.uBitten.value = made.length
    },
    /** Brings an arch down: what was struck is driven the way the boat was going, and the rest drops where it stood. */
    collapse(bridge, { x: metX, z: metZ, nx: awayX, nz: awayZ, hit, slide }) {
      const cut = 0.40 * bridge.span, w = bridge.wide / 2, pile = new Pile(), { x, z, nx, nz } = bridge, struckAt = nearest(metX - x) * nx + nearest(metZ - z) * nz, goingX = slide * awayZ - hit * awayX, goingZ = -slide * awayX - hit * awayZ
      if (bites.uFell.value >= bites.uFallen.value.length) return false
      const slot = bites.uFell.value++
      bridge.fallen = this.fell = true
      bites.uFallen.value[slot].set(x, z, nx, nz)
      bites.uFallenSize.value[slot].set(cut, w + 0.45, SPRINGS, 0)
      brokenEnds(pile, bridge, cut)
      lay(pile)
      for (let i = 0; i < 150; i++) {
        const s = 2 * cut * (random() - 0.5), t = 2 * w * (random() - 0.5), shape = i % 5 === 0 ? CLUMP : i % 3 ? BLOCK : LOOSE, push = (0.35 + 0.45 * random()) * Math.exp(-(((s - struckAt) / 1.6) ** 2))
        throwOut(shape, x + s * nx - t * nz, 2.6 + 1.3 * random() - 0.4 * Math.abs(s) / cut, z + s * nz + t * nx, goingX * push + 0.8 * (random() - 0.5), 0.22 * hit * push - 0.8 * random(), goingZ * push + 0.8 * (random() - 0.5))
      }
      for (let i = 0; i < 46; i++) puff(x + 2 * cut * (random() - 0.5) * nx, 0.8 + 2.6 * random(), z + 2 * cut * (random() - 0.5) * nz, 0.9 + 1.5 * random(), 2.4, 0.34)
      return true
    },
    update: fly,
  }
}
