import * as THREE from 'three'
import { chance } from './chance.js'
import { lump } from './flying-masonry.js'
import { BRICK, EXPOSED, PAVING, PLASTER, Pile, STONE, WITHIN, WOOD } from './masonry.js'

const { max, min, hypot } = Math, COURSE = 0.15

const RUBBLE = [[BRICK, [0.86, 0.74, 0.68]], [BRICK, [0.95, 0.84, 0.76]], [STONE, [0.62, 0.59, 0.53]], [PLASTER, [0.55, 0.40, 0.28]]]

/** what shows through a hole: broken courses round its edge, rooms behind a house's wall, and packed earth below the paving */
export function behind({ r, long, high, y, house, wide, deep, seed, whose = 0, foot = 0, storey = 3.4, gloom = 1, clay = [0.88, 0.76, 0.69] }) {
  const pile = Object.assign(new Pile(), { whose }), chance_ = chance(seed), jag = Array.from({ length: 40 }, chance_)
  pile.mark = house ? WITHIN : EXPOSED
  if (house) {
    for (let up = -1.3 * r * high; up < 1.3 * r * high; up += COURSE) for (const side of [-1, 1]) for (const [near, far, eaten] of [[-0.12, -0.26, 1.0], [-0.26, -0.46, 0.90]]) {
      const edge = long * max(r * r * eaten * eaten - (up / high) ** 2, 0) ** 0.5 + 0.34 * (chance_() - 0.45), low = y + up
      if (low < foot - 0.2 || edge > 1.4 * r * long) continue
      const s0 = side * max(edge, 0), s1 = side * 1.9 * r * long
      pile.of(BRICK, clay.map(v => v * (0.72 + 0.34 * chance_())), chance_(), 0.8).box(min(s0, s1), low, far, max(s0, s1), low + COURSE - 0.004, near, { back: false })
    }
    for (let floor = foot + 0.12; floor < y + 1.2 * r * high; floor += storey) {
      const top = floor + storey - 0.12, near = -0.44
      if (top < y - 1.2 * r * high) continue
      pile.of(PLASTER, [[0.50, 0.45, 0.36], [0.36, 0.42, 0.40], [0.52, 0.36, 0.28]][Math.floor(chance_() * 3)].map(v => v * gloom), chance_(), 0.7)
      pile.face([[-wide, floor, -deep], [wide, floor, -deep], [wide, top, -deep], [-wide, top, -deep]]).face([[-wide, floor, near], [-wide, floor, -deep], [-wide, top, -deep], [-wide, top, near]]).face([[wide, floor, -deep], [wide, floor, near], [wide, top, near], [wide, top, -deep]])
      pile.of(WOOD, [0.16, 0.105, 0.065].map(v => v * gloom), chance_()).face([[-wide, floor, near], [wide, floor, near], [wide, floor, -deep], [-wide, floor, -deep]]).face([[-wide, top, -deep], [wide, top, -deep], [wide, top, near], [-wide, top, near]])
      for (let s = -wide + 0.25; s < wide; s += 0.62) {
        const broken = hypot(s / long, (top - y) / high) < 1.25 * r, from = broken ? -0.45 - 0.7 * chance_() : near
        pile.of(WOOD, [0.13, 0.085, 0.05].map(v => v * gloom), chance_()).box(s - 0.08, top - 0.22, -deep, s + 0.08, top, from)
      }
      pile.of(PAVING, [0.8, 0.8, 0.8].map(v => v * gloom), 0.4).box(-wide, floor - 0.14, -deep, wide, floor - 0.005, near - 0.25 * chance_(), { back: false })
    }
  }
  const GRID = 14, rim = house ? -0.16 : -0.03, row = j => Array.from({ length: GRID + 1 }, (_, i) => {
    const s = 1.22 * (2 * i / GRID - 1), t = 1.22 * (2 * j / GRID - 1), far = hypot(s, t), dent = far < 1 ? Math.sqrt(1 - far * far) : 0
    return [s * r * long, min(y + t * r * high, foot - 0.05 - 0.02 * jag[i]), rim - dent * r * (0.82 + 0.3 * jag[(i * 7 + j * 11) % 40])]
  })
  if (y - r * high < foot) {
    pile.of(BRICK, [0.42, 0.34, 0.28], seed).sheet(Array.from({ length: GRID + 1 }, (_, j) => row(j)))
    pile.mark = EXPOSED
    const heap = Math.round(7 + 16 * min(r, 2.4))
    for (let k = 0; k < heap; k++) {
      const s = r * long * 1.5 * (chance_() - 0.5), out = -0.75 * r * chance_(), size = 0.10 + 0.24 * chance_() * min(r, 1.4), [kind, colour] = RUBBLE[Math.floor(chance_() * RUBBLE.length)]
      lump(pile, kind, colour, [size * 1.7, size * 0.8, size], [s, max(min(y - 0.62 * r * high, foot - 0.1), -0.7) + 0.4 * r * chance_() ** 2, out], new THREE.Euler(6 * chance_(), 6 * chance_(), 6 * chance_()), chance_())
    }
  }
  return pile
}
