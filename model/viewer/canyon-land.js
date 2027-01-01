import * as THREE from 'three'
import { level } from './level.js'
import { chance, layered } from './land-noise.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
export const TILE = 768, FALLS = 16, CELL = 0.5, ALONG = 1536, DEEP = 128
const FLOWS = 5, LAYERS = 1 + 3 * FLOWS

const packed = await fetch('canyon/river.bin.gz').then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
export const first = new Int16Array(packed, 0, ALONG), field = new Int16Array(packed, 2 * ALONG, LAYERS * ALONG * DEEP)
for (let o = 0; o < field.length; o++) if (o % ALONG) field[o] += field[o - 1]
export const rocks = (await fetch('canyon/rocks.json').then(r => r.json())).map(([x, z, girth, high]) => ({ x, z, girth, high }))
const CELLS = ALONG * DEEP, BED = 1 / 800, TOP = 1 / 1000, PACE = 1 / 2000

const turn = 2 * Math.PI / TILE
export const centre = x => 96 + 30 * Math.sin(turn * x) + 11 * Math.sin(2 * turn * x + 1.1) + 5 * Math.sin(5 * turn * x + 0.4)
export const nearest = d => d - TILE * Math.round(d / TILE)

/** one layer of the river between its cells; whatever is a height falls by `falls` at each tile downstream */
function sample(layer, scale, falls, x, z) {
  const u = x / CELL - 0.5, i = Math.floor(u), f = u - i
  let sum = 0
  for (const [column, share] of [[i, 1 - f], [i + 1, f]]) {
    const lap = Math.floor(column / ALONG), k = column - lap * ALONG, v = clamp(z / CELL - 0.5 - first[k], 0, DEEP - 1.001), j = Math.floor(v), o = layer * CELLS + j * ALONG + k
    sum += share * (scale * lerp(field[o], field[o + ALONG], v - j) - falls * lap)
  }
  return sum
}
/** the flows that were worked out, from a calm river to a raging one, blended for the river as it now runs */
function blended(part, scale, falls, x, z) {
  const at = (clamp(level.value, -1, 1) + 1) / 2 * (FLOWS - 1), low = Math.min(Math.floor(at), FLOWS - 2), share = at - low
  const a = sample(1 + 3 * low + part, scale, falls, x, z)
  return share ? lerp(a, sample(1 + 3 * (low + 1) + part, scale, falls, x, z), share) : a
}
export const bedAt = (x, z) => sample(0, BED, FALLS, x, z)
export const surfaceAt = (x, z) => blended(0, TOP, FALLS, x, z)
export const currentAt = (x, z, flow) => flow.set(blended(1, PACE, 0, x, z), blended(2, PACE, 0, x, z))

const MEANS = 384, means = []
function findMeans() {
  const raw = Array.from({ length: MEANS }, (_, i) => surfaceAt(2 * i, centre(2 * i)))
  for (let i = 0; i < MEANS; i++) {
    let sum = 0, total = 0
    for (let k = -14; k <= 14; k++) {
      const w = Math.exp(-((k / 6) ** 2)), q = i + k, lap = Math.floor(q / MEANS)
      sum += w * (raw[q - lap * MEANS] - FALLS * lap)
      total += w
    }
    means[i] = sum / total
  }
  means.at = level.value
}
/** the height the scene is drawn from: the river's surface with its waves and steps smoothed out along its length */
export function datum(x) {
  if (means.at !== level.value) findMeans()
  const u = x / 2, i = Math.floor(u), f = u - i, at = k => { const lap = Math.floor(k / MEANS); return means[k - lap * MEANS] - FALLS * lap }
  const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
  return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
}

/** how high the bed stands above the water over it */
export const bankAt = (x, z) => groundAt(x, z) - surfaceAt(x, z)

const LEDGES = [[0, 0], [5, 4], [7, 17], [17, 23], [20, 46], [38, 56], [43, 96], [72, 112], [78, 158], [120, 172]]
/** the walls climb in cliffs and ledges */
function wallAt(out) {
  if (out <= 0) return 0
  const k = LEDGES.findIndex(([far]) => far > out)
  if (k < 0) return 172 + 0.12 * (out - 120)
  const [x0, y0] = LEDGES[k - 1], [x1, y1] = LEDGES[k]
  return lerp(y0, y1, (out - x0) / (x1 - x0))
}
export const halfWidth = x => 14 + 2.5 * Math.sin(3 * turn * x + 2)
const wrapped = x => x - TILE * Math.floor(x / TILE)
/** how far a place lies outside the river, with the buttresses and gullies of the walls worked in */
export function outside(x, z) {
  const u = wrapped(x) / TILE, slope = (centre(x + 1) - centre(x - 1)) / 2, across = (z - centre(x)) / Math.hypot(1, slope), v = (across + TILE / 2) / TILE, far = Math.abs(across) - halfWidth(x)
  const grown = smoothstep(far, 2, 26)
  return far - 5 - 7 * smoothstep(layered(u, v, 13, 2, 88), 0.42, 0.66) - grown * (26 * (layered(u, v, 9, 3, 41) - 0.42) + 9 * (layered(u, v, 34, 3, 77) - 0.5)) - 2.5 * smoothstep(far, 1, 7) * (layered(u, v, 90, 2, 15) - 0.3)
}
export function groundAt(x, z) {
  const c = centre(x), slope = (centre(x + 1) - centre(x - 1)) / 2, far = Math.abs(z - c) / Math.hypot(1, slope) - halfWidth(x)
  const own = Math.abs(z - c) < 29 ? bedAt(x, z) : -Infinity, falls = -FALLS * x / TILE + 1.5
  if (far < 0.5) return own
  const wall = falls + Math.min(0.42 * far, 2.2) + 0.5 * Math.max(far - 5.2, 0) * smoothstep(far, 5.2, 7) * (1 - smoothstep(far, 12, 20)) + wallAt(outside(x, z))
  return own === -Infinity ? wall : lerp(own, Math.max(wall, Math.min(own, falls + 4)), smoothstep(far, 0.5, 4))
}
export { chance, level }
