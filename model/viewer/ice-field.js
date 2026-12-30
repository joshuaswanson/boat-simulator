import * as THREE from 'three'
import { addFloe, floatFloes, floeGlsl, floes } from './ice-floes.js'
import { iced, origin, weather } from './sea.js'

const { clamp, smoothstep } = THREE.MathUtils
export const CELL = 4, CELLS = 256, PERIOD = CELL * CELLS, AFTER_A_LAP = PERIOD / 2 - 8
const WRAP = CELLS - 1, COUNT = CELLS ** 2, RELIEF = 512, RELIEF_CELL = PERIOD / RELIEF
const LEVEL_ICE = 1.15, RIDGE_KEEL = 5.2

let seed = 20481
const chance = () => {
  seed = seed + 0x6d2b79f5 | 0
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
  return ((t ^ t >>> 14) >>> 0) / 4294967296
}

const map = (data, size, more) => Object.assign(new THREE.DataTexture(data, size, size, THREE.RGBAFormat), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, needsUpdate: true, ...more })
const sites = Uint8Array.from({ length: 4 * COUNT }, () => Math.floor(256 * chance())), state = new Uint8Array(4 * COUNT), floeOf = new Uint8Array(4 * COUNT), whole = new Uint8Array(COUNT), cut = new Uint8Array(COUNT)
export const siteX = (i, j) => CELL * (i + 0.1 + 0.8 * sites[4 * ((j & WRAP) * CELLS + (i & WRAP))] / 255)
export const siteZ = (i, j) => CELL * (j + 0.1 + 0.8 * sites[4 * ((j & WRAP) * CELLS + (i & WRAP)) + 1] / 255)
export const indexOf = (i, j) => (j & WRAP) * CELLS + (i & WRAP)

/** the coarse pattern of floes at one scale: which floe each place belongs to and how far it lies from that floe's edge */
function pattern(across, twist = 0) {
  const size = PERIOD / across, points = Array.from({ length: across ** 2 }, (_, index) => ({ x: chance(), z: chance(), rank: chance(), index }))
  return (x, z, out) => {
    x += twist * (Math.sin(z * 2 * Math.PI * 11 / PERIOD) + 0.6 * Math.sin(z * 2 * Math.PI * 29 / PERIOD + 2))
    z += twist * (Math.sin(x * 2 * Math.PI * 13 / PERIOD + 1) + 0.6 * Math.sin(x * 2 * Math.PI * 31 / PERIOD))
    const ci = Math.floor(x / size), cj = Math.floor(z / size)
    let nearest = 1e9, second = 1e9, own, other
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const p = points[(j + across) % across * across + (i + across) % across], d = Math.hypot((i + p.x) * size - x, (j + p.z) * size - z)
      if (d < nearest) { second = nearest; other = own; nearest = d; own = p } else if (d < second) { second = d; other = p }
    }
    out.rank = own.rank
    out.index = own.index
    out.pair = (own.rank + other.rank) * 7.13 % 1
    out.edge = (second - nearest) / 2
  }
}

const found = { index: 0, rank: 0, pair: 0, edge: 0 }, LEVELS = [16, 40, 88].map(across => ({ sample: pattern(across), floe: new Uint16Array(COUNT), rank: new Float32Array(COUNT), edge: new Float32Array(COUNT) }))
for (const level of LEVELS) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
  level.sample((siteX(i, j) + PERIOD) % PERIOD, (siteZ(i, j) + PERIOD) % PERIOD, found)
  level.floe[j * CELLS + i] = found.index
  level.rank[j * CELLS + i] = found.rank
  level.edge[j * CELLS + i] = found.edge
}

const relief = new Uint8Array(4 * RELIEF ** 2)
{
  const seams = pattern(9, 7), hummocks = pattern(31, 3)
  for (let j = 0; j < RELIEF; j++) for (let i = 0; i < RELIEF; i++) {
    const x = (i + 0.5) * RELIEF_CELL, z = (j + 0.5) * RELIEF_CELL, o = 4 * (j * RELIEF + i)
    seams(x, z, found)
    const tall = found.pair < 0.42 ? 0.45 + 1.3 * found.pair : 0, uneven = 0.72 + 0.28 * Math.sin(x * 2 * Math.PI * 23 / PERIOD) * Math.sin(z * 2 * Math.PI * 27 / PERIOD), wide = 2.6 + 5 * found.pair
    const ridge = tall * uneven * Math.exp(-((found.edge / wide) ** 2))
    hummocks(x, z, found)
    const heaped = found.rank < 0.07 ? 0.34 * smoothstep(found.edge, 1, 9) : 0
    relief[o] = 255 * clamp(Math.max(ridge, heaped), 0, 1)
  }
}

export const ice = {
  uSites: { value: map(sites, CELLS) }, uIce: { value: map(state, CELLS) }, uFloe: { value: map(floeOf, CELLS) }, uPlanes: floes.uPlanes, uRelief: { value: map(relief, RELIEF, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) },
}

/** where every cell of ice lies and which stiff floe it belongs to */
export const ICE_GLSL = /* glsl */`
  uniform sampler2D uSites, uIce, uFloe;
  ${floeGlsl(PERIOD)}
  vec2 siteOf(ivec2 c) { return (vec2(c) + 0.1 + 0.8 * texelFetch(uSites, c & ${WRAP}, 0).rg) * ${CELL.toFixed(1)}; }
  vec4 stateOf(ivec2 c) { return texelFetch(uIce, c & ${WRAP}, 0); }
  bool isIce(ivec2 c) { return stateOf(c).r > 0.5; }
  int floeAt(ivec2 c) { vec2 id = texelFetch(uFloe, c & ${WRAP}, 0).rg * 255.0; return int(id.x + 0.5) + 256 * int(id.y + 0.5); }
  ivec2 cellAt(vec2 w) {
    ivec2 at = ivec2(floor(w / ${CELL.toFixed(1)})), own = at;
    float nearest = 1e9;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      ivec2 c = at + ivec2(i, j);
      vec2 d = siteOf(c) - w;
      float far = dot(d, d);
      if (far < nearest) { nearest = far; own = c; }
    }
    return own;
  }
  int floeNear(vec2 w) {
    ivec2 own = cellAt(w);
    return texelFetch(uFloe, own & ${WRAP}, 0).b > 0.5 ? floeAt(own) : -1;
  }`

const row = (table, x) => {
  const i = Math.max(1, table.findIndex(([at]) => at >= x)), [a, u] = table[i - 1], [b, v] = table[i]
  return u + (v - u) * clamp((x - a) / (b - a), 0, 1)
}
const LOOSENESS = [[0, 14], [0.08, 12], [0.30, 9], [0.52, 7.3], [0.70, 6], [0.85, 4.8], [0.90, 4.2], [1, 0]], STORM_CRACKS = [[0, 0], [6.5, 0], [8, 4.4], [10, 5], [12, 5.6]]
const LEADS = [[0, -1], [4.2, -1], [5, 1.6], [7, 3.6], [14, 7]], LOST = [[0, 0], [5.5, 0], [7, 0.08], [9, 0.24], [12, 0.45], [14, 1.01]]
const CRACKS = [[0, -1], [6.0, -1], [6.8, 0.8], [8.5, 2.4], [14, 4]], ASTRAY = [[0, 0], [6.6, 0], [8, 0.18], [10, 0.45], [14, 0.70]]
const SPLITS = [[0, -1], [7.4, -1], [8.4, 0.5], [14, 1.8]], MELTED = [[0, 0], [7.6, 0], [10, 0.25], [14, 0.55]]
let laidFor = -1, shipI = 0, shipJ = 0, stale = false

/** a gale breaks even an unbroken sheet into floes */
const looseness = () => Math.max(row(LOOSENESS, iced.cover), row(STORM_CRACKS, weather.force))

function lay(loose) {
  laidFor = loose
  const gaps = [LEADS, CRACKS, SPLITS].map(t => row(t, loose)), losses = [LOST, ASTRAY, MELTED].map(t => row(t, loose))
  for (let c = 0; c < COUNT; c++) whole[c] = LEVELS.every((level, k) => level.edge[c] > gaps[k] && level.rank[c] >= losses[k]) ? 1 : 0
  tidy()
  part(loose, gaps[0] > 0)
  for (let c = 0; c < COUNT; c++) write(c)
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) blend(i, j)
  stale = true
}

const before = new Uint8Array(COUNT)
/** drops lone spurs and closes pinholes, so that floes have worn outlines */
function tidy() {
  for (let pass = 0; pass < 2; pass++) {
    before.set(whole)
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      let around = 0
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) around += before[indexOf(a, b)]
      const c = j * CELLS + i
      if (around - before[c] <= 3) whole[c] = 0
      else if (around - before[c] >= 6) whole[c] = 1
    }
  }
}

const AROUND = [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1], [-1, -1], [1, -1]], PARTS_AT = [4.2, 6.45, 7.65], ENDLESS = 2000
const piece = new Float64Array(COUNT), label = new Int32Array(COUNT)
const WITHIN_REACH = Array.from({ length: 25 }, (_, k) => [k % 5 - 2, Math.floor(k / 5) - 2]).sort((p, q) => Math.hypot(...p) - Math.hypot(...q))
function closestFloe(i, j) {
  const near = WITHIN_REACH.find(([a, b]) => whole[indexOf(i + a, j + b)])
  return near ? label[indexOf(i + near[0], j + near[1])] : -1
}

/** tells the floes apart and, once the ice works loose, opens water between those that touch */
function part(loose, opens) {
  piece.fill(0)
  LEVELS.forEach((level, k) => { if (loose > PARTS_AT[k]) for (let c = 0; c < COUNT; c++) piece[c] = piece[c] * 8192 + level.floe[c] })
  if (opens) for (let c = 0; c < COUNT; c++) if (whole[c] && AROUND.some(([a, b]) => { const n = indexOf(c % CELLS + a, Math.floor(c / CELLS) + b); return whole[n] && piece[n] !== piece[c] })) whole[c] = 0
  label.fill(-1)
  floes.count = 0
  for (let first = 0; first < COUNT; first++) if (whole[first] && label[first] < 0) {
    const reached = [[first % CELLS, Math.floor(first / CELLS)]], id = floes.count
    label[first] = id
    let x = 0, z = 0
    for (let k = 0; k < reached.length; k++) {
      const [i, j] = reached[k]
      x += siteX(i, j)
      z += siteZ(i, j)
      for (const [a, b] of AROUND) {
        const n = indexOf(i + a, j + b)
        if (!whole[n] || label[n] >= 0 || piece[n] !== piece[first]) continue
        label[n] = id
        reached.push([i + a, j + b])
      }
    }
    addFloe(x / reached.length, z / reached.length, reached.length * CELL ** 2, reached.length > ENDLESS)
  }
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const c = j * CELLS + i, id = whole[c] ? label[c] : closestFloe(i, j)
    floeOf[4 * c] = id & 255
    floeOf[4 * c + 1] = id >> 8 & 255
    floeOf[4 * c + 2] = id < 0 ? 0 : 255
  }
  ice.uFloe.value.needsUpdate = true
}

function write(c) {
  state[4 * c] = 255 * whole[c]
  state[4 * c + 1] = 255 * cut[c]
}

function blend(i, j) {
  let some = 0, all = 1, inside = 1
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
    const c = indexOf(a, b), here = whole[c] && !cut[c]
    some |= here
    all &= here
    if (Math.abs(a - i) < 2 && Math.abs(b - j) < 2) inside &= here
  }
  state[4 * indexOf(i, j) + 2] = some && !all ? 255 : 0
  state[4 * indexOf(i, j) + 3] = 255 * inside
}

function mend(i, j) {
  const c = indexOf(i, j)
  if (!cut[c]) return
  cut[c] = 0
  write(c)
  blend(i, j)
  stale = true
}

/** forgets the channel a full period behind so that untouched ice always lies ahead */
export function followShip() {
  if (Math.abs(looseness() - laidFor) > 0.06) lay(looseness())
  const i = Math.floor(origin.x / CELL), j = Math.floor(origin.y / CELL)
  if (Math.abs(i - shipI) > CELLS || Math.abs(j - shipJ) > CELLS) [shipI, shipJ] = [i, j]
  for (; shipI !== i; shipI += Math.sign(i - shipI)) for (let k = 0; k < CELLS; k++) mend(shipI + CELLS / 2, k)
  for (; shipJ !== j; shipJ += Math.sign(j - shipJ)) for (let k = 0; k < CELLS; k++) mend(k, shipJ + CELLS / 2)
  if (stale) ice.uIce.value.needsUpdate = true
  stale = false
  floatFloes(PERIOD)
}

export function refreeze() {
  cut.fill(0)
  lay(looseness())
}

export function cellAt(x, z, out) {
  const ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
  let nearest = 1e9
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const d = (siteX(i, j) - x) ** 2 + (siteZ(i, j) - z) ** 2
    if (d < nearest) { nearest = d; out.i = i; out.j = j }
  }
  out.ice = Boolean(whole[indexOf(out.i, out.j)]) && !cut[indexOf(out.i, out.j)]
  return out
}

export function breakUp({ i, j }) {
  const c = indexOf(i, j)
  if (cut[c]) return false
  cut[c] = 1
  write(c)
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) blend(a, b)
  stale = true
  return Boolean(whole[c])
}

export function ridgeAt(x, z) {
  const u = Math.floor(x / RELIEF_CELL) & RELIEF - 1, v = Math.floor(z / RELIEF_CELL) & RELIEF - 1
  return relief[4 * (v * RELIEF + u)] / 255
}
export const thicknessAt = (x, z) => LEVEL_ICE + RIDGE_KEEL * ridgeAt(x, z)

/** the outline of one cell, about its own middle */
export function outline(i, j) {
  const x = siteX(i, j), z = siteZ(i, j)
  let ring = [[-9, -9], [9, -9], [9, 9], [-9, 9]]
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
    if (a === i && b === j) continue
    const nx = siteX(a, b) - x, nz = siteZ(a, b) - z
    ring = sliced(ring, nx, nz, (nx * nx + nz * nz) / 2)
  }
  return ring
}

/** keeps the part of a convex outline where nx·x + nz·z stays under a limit */
export function sliced(ring, nx, nz, limit) {
  const kept = []
  ring.forEach(([x, z], k) => {
    const [u, w] = ring[(k + 1) % ring.length], a = nx * x + nz * z - limit, b = nx * u + nz * w - limit
    if (a <= 0) kept.push([x, z])
    if (a * b < 0) kept.push([x + (u - x) * a / (a - b), z + (w - z) * a / (a - b)])
  })
  return kept
}
