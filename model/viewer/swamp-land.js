import * as THREE from 'three'
import { level } from './level.js'

export { level }
export const TILE = 256
const { smoothstep, lerp } = THREE.MathUtils
const TAU = 2 * Math.PI, CELL = 0.5, SIZE = TILE / CELL
const wrap = v => v - TILE * Math.floor(v / TILE)
/** the shortest way from one place to another on land that repeats */
export const nearest = d => d - TILE * Math.round(d / TILE)

export function chance(seed) {
  let s = seed | 0
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}

/** smooth noise which repeats after `px` by `py` cells */
export function noise(x, y, px, py, seed) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), at = (a, b) => hash(((i + a) % px + px) % px, ((j + b) % py + py) % py, seed)
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v)
}

export function layered(x, y, cells, octaves, seed) {
  let sum = 0, share = 0.5, total = 0
  for (let k = 0; k < octaves; k++) {
    sum += share * noise(x * cells, y * cells, cells, cells, seed + k)
    total += share
    share *= 0.5
    cells *= 2
  }
  return sum / total
}

const bayou = x => 34 * Math.sin(TAU * x / TILE) + 15 * Math.sin(2 * TAU * x / TILE + 1.1) + 2 * Math.sin(5 * TAU * x / TILE)
const slough = z => 116 + 24 * Math.sin(TAU * z / TILE + 0.6) + 9 * Math.sin(3 * TAU * z / TILE)
export const channelAt = bayou
const slopeOf = (f, v) => (f(v + 0.5) - f(v - 0.5))
const fromBayou = (x, z) => Math.abs(nearest(z - bayou(x))) / Math.hypot(1, slopeOf(bayou, x))

/** how far a place is from the middle of open water, where 1 is the water's edge */
export function openness(x, z) {
  const across = fromBayou(x, z), aside = Math.abs(nearest(x - slough(z))) / Math.hypot(1, slopeOf(slough, z))
  const wide = 13 + 3.5 * Math.sin(2 * TAU * x / TILE + 2) + 3.5 * noise(x / TILE * 16, z / TILE * 16, 16, 16, 5), narrow = 6 + 3 * noise(x / TILE * 16, z / TILE * 16, 16, 16, 9)
  const pond = Math.hypot(nearest(x - 66), nearest(z - 40)) / 30
  return Math.min(across / wide, aside / narrow, pond)
}

function shape(x, z) {
  const u = wrap(x) / TILE, v = wrap(z) / TILE, open = openness(x, z), rolls = layered(u, v, 9, 3, 21), rough = layered(u, v, 52, 3, 33)
  const forest = -0.42 + 1.7 * Math.max(rolls - 0.46, 0) * 1.5 + 0.30 * (rough - 0.5)
  const bed = -1.5 + 0.35 * rough - 2.4 * (1 - smoothstep(open, 0.12, 0.66))
  return lerp(bed, Math.min(forest, 0.62 + 0.2 * (rough - 0.5)), smoothstep(open, 0.62, 1.32))
}

const heights = new Float32Array(SIZE * SIZE)
for (let j = 0, o = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++, o++) heights[o] = shape(i * CELL, j * CELL)

export function groundAt(x, z) {
  const u = wrap(x) / CELL, v = wrap(z) / CELL, i = Math.floor(u) % SIZE, j = Math.floor(v) % SIZE, f = u - Math.floor(u), g = v - Math.floor(v), a = (i + 1) % SIZE, b = (j + 1) % SIZE
  return lerp(lerp(heights[j * SIZE + i], heights[j * SIZE + a], f), lerp(heights[b * SIZE + i], heights[b * SIZE + a], f), g)
}

/** the height of the land over the water as it stands now */
export const bankAt = (x, z) => groundAt(x, z) - level.value

/** the same, for the land as it is drawn, in flat triangles a metre wide */
export function drawnBankAt(x, z) {
  const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, across = groundAt(i + 1, j), along = groundAt(i, j + 1)
  if (f + g < 1) return groundAt(i, j) * (1 - f - g) + across * f + along * g - level.value
  return groundAt(i + 1, j + 1) * (f + g - 1) + across * (1 - g) + along * (1 - f) - level.value
}

/** the one house in the swamp, which does not repeat with the land: on stilts over the shallows, its porch towards the bayou: x along the bank, z away from the water */
export const HOUSE = { x: 44.3, z: 47, turn: 0.22 }
const houseX = Math.cos(HOUSE.turn), houseZ = Math.sin(HOUSE.turn)
export const inHouse = (x, z) => { const dx = nearest(x - HOUSE.x), dz = nearest(z - HOUSE.z); return [dx * houseX - dz * houseZ, dx * houseZ + dz * houseX] }
const fromHouse = (x, z) => [wrap(HOUSE.x + x * houseX + z * houseZ), wrap(HOUSE.z - x * houseZ + z * houseX)]
const clearOfHouse = room => ({ x, z }) => { const [a, b] = inHouse(x, z); return Math.abs(a) > 3.4 + room || b < -7 - room || b > 3.4 + room }
export const stilts = [
  ...[-2.5, -1.25, 0, 1.25, 2.5].flatMap(x => [-3.1, -1.7, -0.3, 1.1, 2.4].map(z => [x, z, 0.8, true])),
  ...[0.45, 1.4, 2.35].flatMap(x => [-6.5, -5.7, -4.8].map(z => [x, z, 0.45, false])),
].map(([x, z, girth, tall]) => { const [atX, atZ] = fromHouse(x, z); return { x: atX, z: atZ, girth, tall } })

/** things growing at random, no two closer than `apart` */
function scatter(seed, apart, wanted) {
  const random = chance(seed), cells = Math.floor(TILE / apart), size = TILE / cells, found = []
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const x = (i + 0.12 + 0.76 * random()) * size, z = (j + 0.12 + 0.76 * random()) * size, pick = random(), item = wanted(x, z, pick, random)
    if (item) found.push({ x, z, turn: TAU * random(), ...item })
  }
  return found
}

const thicket = (x, z) => layered(wrap(x) / TILE, wrap(z) / TILE, 11, 2, 71)
const FAIRWAY = 11
const CYPRESS = [0, 1, 2, 3], SNAG = 4, BROADLEAF = [5, 6]
export const trees = scatter(3, 4.3, (x, z, pick, random) => {
  const open = openness(x, z), y = groundAt(x, z)
  if (fromBayou(x, z) < FAIRWAY) return null
  if (open < 1.02) return open > 0.80 && pick < 0.05 ? { kind: CYPRESS[Math.floor(4 * random())], size: 0.55 + 0.3 * random(), y } : null
  const crowded = 0.30 + 0.75 * smoothstep(thicket(x, z), 0.35, 0.65)
  if (pick > crowded) return null
  const kind = random() < 0.045 ? SNAG : y > 0.10 && random() < 0.62 ? BROADLEAF[Math.floor(2 * random())] : CYPRESS[Math.floor(4 * random())]
  return { kind, size: 0.62 + 0.62 * random() ** 1.4, y }
})

const GRID = 8, keyOf = (i, j) => (j % (TILE / GRID)) * (TILE / GRID) + i % (TILE / GRID)
export function indexed(items) {
  const cells = Array.from({ length: (TILE / GRID) ** 2 }, () => [])
  for (const item of items) cells[keyOf(Math.floor(item.x / GRID), Math.floor(item.z / GRID))].push(item)
  /** calls back with every item within reach, wherever its nearest copy stands */
  return (x, z, reach, found) => {
    const span = Math.min(Math.ceil(reach / GRID), TILE / GRID / 2 - 1), i0 = Math.floor(x / GRID), j0 = Math.floor(z / GRID), n = TILE / GRID
    for (let j = j0 - span; j <= j0 + span; j++) for (let i = i0 - span; i <= i0 + span; i++) for (const item of cells[((j % n) + n) % n * n + ((i % n) + n) % n]) {
      const dx = nearest(item.x - x), dz = nearest(item.z - z), far = dx * dx + dz * dz
      if (far < reach * reach) found(item, dx, dz, Math.sqrt(far))
    }
  }
}
export const TRUNK = [0.62, 0.50, 0.74, 0.42, 0.36, 0.27, 0.22]
const trunksAnywhere = indexed(trees)
/** those still standing */
export const trunksNear = (x, z, reach, found) => trunksAnywhere(x, z, reach, (tree, dx, dz, far) => { if (!tree.felled) found(tree, dx, dz, far) })

export const knees = trees.filter(t => t.kind < 4).flatMap((tree, k) => {
  const random = chance(900 + k), count = Math.floor(9 * random() ** 1.6 * tree.size)
  return Array.from({ length: count }, () => {
    const a = TAU * random(), r = TRUNK[tree.kind] * tree.size * 1.7 + 0.35 + 2.2 * random(), x = wrap(tree.x + r * Math.cos(a)), z = wrap(tree.z + r * Math.sin(a)), y = groundAt(x, z)
    return { x, z, y, turn: TAU * random(), kind: Math.floor(3 * random()), size: 0.35 + 0.75 * random() ** 2 + Math.max(-y, 0) * 0.9 }
  }).filter(({ x, z }) => openness(x, z) > 0.95)
})

export const reeds = scatter(11, 1.05, (x, z, pick, random) => {
  const y = groundAt(x, z), open = openness(x, z)
  if (open < 0.86 || y < -0.42) return null
  const patch = layered(wrap(x) / TILE, wrap(z) / TILE, 19, 2, 101), edge = 1 - smoothstep(open, 1.05, 1.9)
  return pick < smoothstep(patch + 0.22 * edge, 0.50, 0.68) * 0.9 ? { y, kind: random() < 0.22 ? 1 : 0, size: 0.75 + 0.55 * random() } : null
}).filter(clearOfHouse(0.4))

export const ferns = scatter(17, 1.25, (x, z, pick, random) => {
  const y = groundAt(x, z), patch = layered(wrap(x) / TILE, wrap(z) / TILE, 23, 2, 131)
  return y > 0.03 && pick < 0.75 * smoothstep(patch, 0.40, 0.60) ? { y, kind: 0, size: 0.6 + 0.7 * random() } : null
})

export const lilies = scatter(23, 0.78, (x, z, pick, random) => {
  const open = openness(x, z), y = groundAt(x, z), patch = layered(wrap(x) / TILE, wrap(z) / TILE, 15, 2, 151)
  if (y > -0.35 || open < 0.52 || open > 1.25) return null
  return pick < 0.95 * smoothstep(patch, 0.54, 0.62) ? { y: 0, bed: y, kind: random() < 0.07 ? 1 : 0, size: 0.55 + 0.75 * random() } : null
}).filter(clearOfHouse(0.3))

export const logs = scatter(29, 13, (x, z, pick, random) => {
  const open = openness(x, z), y = groundAt(x, z)
  return pick < 0.30 && open > 0.80 && y > -0.75 ? { y: Math.max(y, -0.10), kind: 0, size: 0.7 + 0.7 * random() } : null
}).filter(clearOfHouse(4.5))

export const carcasses = scatter(41, 8, (x, z, pick, random) => {
  const open = openness(x, z), y = groundAt(x, z)
  return open > 0.42 && open < 1.05 && y < -0.2 && pick < 0.24 ? { y: 0, bed: y, kind: 0, size: 0.75 + 0.6 * random() } : null
}).filter(fish => trees.every(tree => Math.hypot(nearest(tree.x - fish.x), nearest(tree.z - fish.z)) > 1.6)).filter(clearOfHouse(0.5))
export const midges = scatter(43, 15, (x, z, pick) => {
  const open = openness(x, z)
  return open > 0.55 && open < 1.25 && pick < 0.45 ? { y: groundAt(x, z) } : null
})

export const kneesNear = indexed(knees), logsNear = indexed(logs), stiltsAnywhere = indexed(stilts)
/** whether a place is on the same stretch of the endless land as the house */
export const aboutHouse = (x, z) => Math.abs(x - HOUSE.x) < TILE / 2 && Math.abs(z - HOUSE.z) < TILE / 2
export const stiltsNear = (x, z, reach, found) => { if (aboutHouse(x, z)) stiltsAnywhere(x, z, reach, found) }

export function groundMap() {
  const n = SIZE, data = new Float32Array(4 * n * n)
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o++) {
    const x = i * CELL, z = j * CELL, open = openness(x, z), weed = layered(i / n, j / n, 13, 4, 201)
    data[4 * o] = heights[o]
    data[4 * o + 2] = smoothstep(weed + 0.30 * smoothstep(open, 0.55, 1.35), 0.60, 0.74)
    data[4 * o + 3] = open
  }
  for (const { x, z, kind, size } of trees) {
    const r = TRUNK[kind] * size * 1.5, span = Math.ceil(r / CELL) + 1, ci = Math.round(x / CELL), cj = Math.round(z / CELL)
    for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
      const o = 4 * (((cj + j) % n + n) % n * n + ((ci + i) % n + n) % n), far = Math.hypot((ci + i) * CELL - x, (cj + j) * CELL - z)
      data[o + 1] = Math.max(data[o + 1], 1 - smoothstep(far, r * 0.6, r + CELL))
    }
  }
  const half = new THREE.DataTexture(Uint16Array.from(data, THREE.DataUtils.toHalfFloat), n, n, THREE.RGBAFormat, THREE.HalfFloatType)
  Object.assign(half, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
  return half
}
