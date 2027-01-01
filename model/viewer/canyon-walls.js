import * as THREE from 'three'
import { FALLS, TILE, centre, groundAt, halfWidth } from './canyon-land.js'
import { bedding } from './canyon-beds.js'
import { layered } from './land-noise.js'
import { LAPS, PIECES } from './canyon-scale.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const COLUMNS = 2 * TILE, LOW = 3, FLOOR = 56, CREST = 174, FINE_WITHIN = 88
const falls = x => 1.5 - FALLS * x / TILE

const heights = []
for (let y = LOW, step = 0.42; y < CREST; y += step) { heights.push(y); if (y > 34) step = Math.min(step * 1.018, 1.7) }
const SIDE = FLOOR + heights.length + 4, WIDE = 2 * SIDE - 1

const outs = []
for (let a = 0; a < 215; a += a < 55 ? 0.3 : 0.7) outs.push(a)
/** how far from the middle of the river the wall reaches each height on its way up */
function climb(x, side) {
  const c = centre(x), foot = falls(x), at = new Float32Array(heights.length + 1)
  const last = outs.findLastIndex(out => out < halfWidth(x) + 5 && groundAt(x, c + side * out) - foot < LOW)
  let k = 0, top = -Infinity, was = 0
  for (let n = Math.max(last, 0); n < outs.length && k < heights.length; n++) {
    const y = groundAt(x, c + side * outs[n]) - foot
    if (y <= top) continue
    while (k < heights.length && y >= heights[k]) { at[k] = n && top > -Infinity ? lerp(was, outs[n], clamp((heights[k] - top) / (y - top), 0, 1)) : outs[n]; k++ }
    top = y
    was = outs[n]
  }
  for (; k <= heights.length; k++) at[k] = k ? at[k - 1] + 2 : 0
  return at
}

const step = (x, edge) => x < edge ? 1 : 0
const scatter = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s) }
/** how far the weather has eaten into the wall: soft beds stand back under hard ones, which have broken off in blocks along their joints */
function eaten(x, high, side, stratum) {
  const { hard, blocks, edge } = bedding(stratum), u = x / TILE, many = Math.round(TILE / blocks), wander = 0.5 * (layered(u, high / TILE, 220, 2, 61) - 0.5)
  const joint = u * many + scatter(blocks, side, 1) + wander, k = ((Math.floor(joint) % many) + many) % many, crack = Math.min(joint - Math.floor(joint), 1 - joint + Math.floor(joint)) * blocks
  const pillars = u * 96 + 1.6 * layered(u, high / TILE, 60, 2, 17 + side), pillar = ((Math.floor(pillars) % 96) + 96) % 96, cleft = Math.min(pillars - Math.floor(pillars), 1 - pillars + Math.floor(pillars)) * 8
  const shed = 7 * layered(u, high / TILE + 0.3 * side, 40, 3, 91), slab = Math.floor(shed) + smoothstep(shed - Math.floor(shed), 0.42, 0.50)
  return (1 - hard) * 1.25 + (scatter(k, blocks, side) - 0.5) * 1.3 * hard + 0.5 * hard * (1 - smoothstep(crack, 0.15, 0.55)) + 0.14 * edge + 1.15 * (slab - 3.4) + (scatter(pillar, side, 5) - 0.5) * 1.8 + 1.5 * (1 - smoothstep(cleft, 0.2, 0.9)) * step(scatter(pillar, side, 9), 0.55) + 0.5 * (layered(u, high / TILE, 300, 2, 33 + side) - 0.5)
}

/** the foot of the wall, where floods have plucked blocks out of it and worn what is left */
function plucked(x, high, side) {
  const u = x / TILE, course = high / 0.85 + 2.2 * layered(u, 0.3 + 0.2 * side, 50, 2, 140), row = Math.floor(course), many = 300 + 40 * (((row % 3) + 3) % 3)
  const joint = u * many + scatter(row, side, 21) + 1.1 * layered(u, high / TILE, 190, 2, 23), k = ((Math.floor(joint) % many) + many) % many, seam = Math.min(joint - Math.floor(joint), 1 - joint + Math.floor(joint)), lip = course - row
  return 0.62 * scatter(k, row, side + 31) ** 1.5 + 0.30 * (1 - smoothstep(seam, 0.05, 0.22)) + 0.16 * lip + 0.9 * (layered(u, high / TILE, 130, 3, 51 + side) - 0.42)
}

/** the walls and the bed of the river, as one sheet whose rows follow the beds of the stone */
export function createWalls(land, material) {
  const many = (COLUMNS + 1) * WIDE, at = new Float32Array(3 * many), normal = new Int8Array(4 * many), strata = new Float32Array(2 * many), bites = new Float32Array(many)
  for (const side of [-1, 1]) {
    const reached = Array.from({ length: TILE + 1 }, (_, x) => x < TILE ? climb(x, side) : null)
    reached[TILE] = reached[0]
    for (let i = 0; i <= COLUMNS; i++) {
      const x = i / 2, near = reached[i >> 1], other = reached[Math.min((i >> 1) + i % 2, TILE)], c = centre(x), foot = falls(x), a = k => (near[k] + other[k]) / 2, tilts = bend(x)
      for (let j = 0; j < SIDE; j++) {
        const o = i * WIDE + SIDE - 1 + side * j
        if (side > 0 && !j) continue
        let out, y, bite = 0
        if (j < FLOOR) {
          out = a(0) * (1 - (1 - j / FLOOR) ** 1.6)
          y = groundAt(x, c + side * out)
          const high = y - foot
          bite = plucked(x % TILE, high, side) * smoothstep(out, a(0) - 4.5, a(0) - 2) * smoothstep(high, -2.5, -1)
          out += bite
        } else if (j < FLOOR + heights.length) {
          const k = j - FLOOR, high = heights[k], steep = k ? (high - heights[k - 1]) / Math.max(a(k) - a(k - 1), 0.02) : 1
          bite = eaten(x % TILE, high, side, high + tilts) * smoothstep(high, LOW + 0.2, LOW + 4) * smoothstep(steep, 0.7, 2.2) + plucked(x % TILE, high, side) * (1 - smoothstep(high, LOW, LOW + 2.5))
          out = a(k) + bite
          y = foot + high
        } else { out = a(heights.length - 1) + 12 * (j - FLOOR - heights.length + 1) ** 2; y = foot + CREST + 0.05 * (out - a(heights.length - 1)) }
        at[3 * o] = x
        at[3 * o + 1] = y
        at[3 * o + 2] = c + side * out
        strata[2 * o] = y - foot + tilts
        bites[o] = bite
      }
    }
  }
  const along = new THREE.Vector3(), up = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3()
  const point = (i, j, v) => { const lap = i < 0 ? -1 : i > COLUMNS ? 1 : 0, o = 3 * ((i - lap * COLUMNS) * WIDE + clamp(j, 0, WIDE - 1)); return v.set(at[o] + lap * TILE, at[o + 1] - FALLS * lap, at[o + 2]) }
  for (let i = 0; i <= COLUMNS; i++) for (let j = 0; j < WIDE; j++) {
    const o = i * WIDE + j
    along.subVectors(point(i + 1, j, to), point(i - 1, j, from))
    up.subVectors(point(i, j + 1, to), point(i, j - 1, from)).cross(along).normalize()
    normal.set([127 * up.x, 127 * up.y, 127 * up.z], 4 * o)
    let sum = 0
    for (const [di, dj] of [[0, 3], [0, -3], [0, 7], [0, -7], [4, 0], [-4, 0]]) sum += bites[((i + di + COLUMNS) % COLUMNS) * WIDE + clamp(j + dj, 0, WIDE - 1)]
    strata[2 * o + 1] = bites[o] - sum / 6
  }
  const pieces = [], span = COLUMNS / PIECES
  for (let p = 0; p < PIECES; p++) {
    const first = p * span * WIDE, count = (span + 1) * WIDE, attributes = {
      position: new THREE.BufferAttribute(at.slice(3 * first, 3 * (first + count)), 3), normal: new THREE.BufferAttribute(normal.slice(4 * first, 4 * (first + count)), 4, true), strata: new THREE.BufferAttribute(strata.slice(2 * first, 2 * (first + count)), 2),
    }
    const [fine, coarse] = INDICES.map(index => { const g = new THREE.BufferGeometry(); for (const name in attributes) g.setAttribute(name, attributes[name]); g.setIndex(index); g.computeBoundingSphere(); return g })
    for (const lap of LAPS) {
      const meshes = [fine, coarse].map(geometry => {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.position.set(lap * TILE, -FALLS * lap, 0)
        Object.assign(mesh, { castShadow: true, receiveShadow: true })
        land.add(mesh)
        return mesh
      })
      pieces.push({ meshes, lap, from: p * TILE / PIECES, to: (p + 1) * TILE / PIECES })
    }
  }
  return {
    whole: pieces.filter(({ lap }) => !lap).map(({ meshes: [fine] }) => fine),
    settle(x, lap) {
      for (const { meshes: [fine, coarse], lap: own, from, to } of pieces) {
        const start = (lap + own) * TILE, far = Math.max(start + from - x, x - start - to, 0)
        fine.visible = far < FINE_WITHIN
        coarse.visible = !fine.visible
      }
    },
  }
}
/** the beds lie almost level, rising and dipping a little along the river */
const bend = x => 5 * (layered(x % TILE / TILE, 0.5, 5, 2, 200) - 0.5)

const INDICES = (() => {
  const span = COLUMNS / PIECES, fine = [], coarse = [], at = (i, j) => i * WIDE + j, last = WIDE - 1
  for (let i = 0; i < span; i++) for (let j = 0; j < last; j++) fine.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j))
  for (let i = 0; i < span; i += 2) for (let j = 0; j < last; j += 2) {
    const a = at(i, j), b = at(i, j + 2), c = at(i + 2, j), d = at(i + 2, j + 2), left = at(i, j + 1), right = at(i + 2, j + 1)
    if (i === 0) coarse.push(a, left, c, left, b, d, left, d, c)
    else if (i === span - 2) coarse.push(a, b, right, a, right, c, b, d, right)
    else coarse.push(a, b, c, b, d, c)
  }
  return [fine, coarse].map(index => new THREE.BufferAttribute(Uint32Array.from(index), 1))
})()
