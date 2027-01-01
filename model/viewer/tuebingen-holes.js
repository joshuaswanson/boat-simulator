import * as THREE from 'three'
import { behind } from './broken-wall.js'
import { chance } from './chance.js'
import { Pile, WOOD } from './masonry.js'
import { HOLES, holes } from './tuebingen-facade.js'
import { pour } from './venice-parts.js'

const { cbrt, hypot, min, random } = Math, GLOOM = 0.3, ATTIC = 0.55

/** the dark under a broken roof, seen between its rafters; `high` runs up the slope */
function attic(r, seed) {
  const pile = new Pile(), chance_ = chance(seed), wide = 1.7 * r, dark = [0.022, 0.016, 0.011]
  pile.of(WOOD, dark, seed, 0.6).face([[-wide, -wide, -ATTIC], [wide, -wide, -ATTIC], [wide, wide, -ATTIC], [-wide, wide, -ATTIC]])
  for (const [a, b] of [[[-wide, -wide], [-wide, wide]], [[wide, wide], [wide, -wide]], [[wide, -wide], [-wide, -wide]], [[-wide, wide], [wide, wide]]]) pile.face([[...a, -0.06], [...a, -ATTIC], [...b, -ATTIC], [...b, -0.06]])
  pile.of(WOOD, [0.10, 0.068, 0.042], seed)
  for (let s = -wide + 0.5 * chance_(); s < wide; s += 0.68) {
    if (Math.abs(s) > 0.8 * r) { pile.box(s - 0.06, -wide, -0.22, s + 0.06, wide, -0.08); continue }
    const half = Math.sqrt(r * r - s * s) * (0.5 + 0.4 * chance_())
    pile.box(s - 0.06, -wide, -0.22, s + 0.06, -half, -0.08).box(s - 0.06, half + 0.1 * chance_(), -0.22, s + 0.06, wide, -0.08)
  }
  for (let t = -wide; t < wide; t += 0.16) {
    const half = Math.sqrt(Math.max(r * r - t * t, 0))
    for (const side of [-1, 1]) {
      const from = half + 0.16 * (chance_() - 0.7)
      if (from < wide) pile.of(WOOD, [0.15, 0.105, 0.066], chance_()).box(min(side * from, side * wide), t, -0.08, Math.max(side * from, side * wide), t + 0.045, -0.045)
    }
  }
  return pile
}

/** Holes that shot has made in the walls and roofs of the town, and places where it has only knocked the face off the stone. */
export function createHoles({ land, material }) {
  const made = []

  function open(hole) {
    hole.mesh?.removeFromParent()
    hole.mesh?.geometry.dispose()
    hole.mesh = null
    if (hole.chipped) return
    const { x, y, z, nx, ny, nz, r, roof, deep, wide, foot, seed } = hole, pile = new Pile()
    if (roof) {
      const level = hypot(nx, nz) || 1, [rx, rz] = [nz / level, -nx / level], up = [ny * rz, nz * rx - nx * rz, -ny * rx]
      if (up[1] < 0) up.forEach((v, i) => { up[i] = -v })
      pour(pile, attic(r, seed), ([s, t, out]) => [x + s * rx + t * up[0] + out * nx, y + t * up[1] + out * ny, z + s * rz + t * up[2] + out * nz])
    } else pour(pile, behind({ r, long: 1, high: 1, y, house: true, wide: min(wide, 1.4 * r + 0.6), deep, seed, foot, storey: 2.9, gloom: GLOOM, clay: [0.62, 0.60, 0.58] }), ([s, up, out]) => [x + s * nz + out * nx, up, z - s * nx + out * nz])
    hole.mesh = Object.assign(new THREE.Mesh(pile.geometry(), material), { receiveShadow: true })
    land.add(hole.mesh)
  }
  function show() {
    made.forEach(({ x, y, z, nx, ny, nz, r, chipped }, k) => {
      holes.uHoles.value[k].set(x, y, z, chipped ? -r : r)
      holes.uHoleWays.value[k].set(nx, ny, nz)
    })
    holes.uHoled.value = made.length
  }
  return {
    made,
    /** breaks a hole of radius `r`, or widens the one that is there already; the oldest is mended when there are too many */
    breach(hole) {
      const old = made.find(one => Boolean(one.chipped) === Boolean(hole.chipped) && hypot(one.x - hole.x, one.y - hole.y, one.z - hole.z) < 0.9 * one.r)
      if (old) old.r = min(cbrt(old.r ** 3 + hole.r ** 3), 1.6 * hole.r)
      else {
        if (made.length >= HOLES) { const [gone] = made.splice(0, 1); gone.mesh?.removeFromParent(); gone.mesh?.geometry.dispose() }
        made.push({ ...hole, seed: random() })
      }
      open(old ?? made.at(-1))
      show()
    },
  }
}
