import * as THREE from 'three'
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
const sites = Uint8Array.from({ length: 4 * COUNT }, () => Math.floor(256 * chance())), state = new Uint8Array(4 * COUNT), whole = new Uint8Array(COUNT), cut = new Uint8Array(COUNT)
export const siteX = (i, j) => CELL * (i + 0.1 + 0.8 * sites[4 * ((j & WRAP) * CELLS + (i & WRAP))] / 255)
export const siteZ = (i, j) => CELL * (j + 0.1 + 0.8 * sites[4 * ((j & WRAP) * CELLS + (i & WRAP)) + 1] / 255)
const indexOf = (i, j) => (j & WRAP) * CELLS + (i & WRAP)

/** the coarse pattern of floes at one scale: which floe each place belongs to and how far it lies from that floe's edge */
function pattern(across, twist = 0) {
  const size = PERIOD / across, points = Array.from({ length: across ** 2 }, () => ({ x: chance(), z: chance(), rank: chance() }))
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
    out.pair = (own.rank + other.rank) * 7.13 % 1
    out.edge = (second - nearest) / 2
  }
}

const found = { rank: 0, pair: 0, edge: 0 }, LEVELS = [16, 40, 88].map(across => ({ sample: pattern(across), rank: new Float32Array(COUNT), edge: new Float32Array(COUNT) }))
for (const level of LEVELS) for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
  level.sample((siteX(i, j) + PERIOD) % PERIOD, (siteZ(i, j) + PERIOD) % PERIOD, found)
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
  uSites: { value: map(sites, CELLS) }, uIce: { value: map(state, CELLS) }, uRelief: { value: map(relief, RELIEF, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) },
}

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

function write(c) {
  state[4 * c] = 255 * whole[c]
  state[4 * c + 1] = 255 * cut[c]
}

function blend(i, j) {
  let some = 0, all = 1
  for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) {
    const c = indexOf(a, b), here = whole[c] && !cut[c]
    some |= here
    all &= here
  }
  state[4 * indexOf(i, j) + 2] = some && !all ? 255 : 0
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
