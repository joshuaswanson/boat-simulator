import * as THREE from 'three'
import { BRICK, INSIDE, LYING, PLASTER, Pile, RUBBLE, STONE, TILES, WOOD } from './masonry.js'
import { chance } from './chance.js'

const { min, max, floor, hypot, cos, sin, PI } = Math, SPILLS = 9, STEEP = 0.85, WALL = 0.32, CLEAR_OF_HER = 1.3, A_BROKEN_FLOOR = 1.5, THROUGH_A_WALL = 1, ROOF_THICK = 0.14
export const STOREY = 3.15
const OLD_TIMBER = [0.20, 0.135, 0.085], BOARDS = [0.30, 0.21, 0.135], ISTRIAN = [0.60, 0.57, 0.50], LIMED = [0.56, 0.52, 0.45]
const turn = new THREE.Quaternion(), euler = new THREE.Euler(), matrix = new THREE.Matrix4(), own_ = new THREE.Matrix4(), whole = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3(), p = new THREE.Vector3(), slopes = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
const placed = ([x, y, z]) => { p.set(x, y, z).applyMatrix4(matrix); return [p.x, p.y, p.z] }

/** a broken-off piece of something flat: a ragged outline `wide` by `long`, `thick` through */
function slab(pile, random, wide, long, thick, { top, under, rim }) {
  const many = 9 + floor(5 * random()), corner = 1.2 + 1.6 * random()
  const round = Array.from({ length: many }, (_, k) => {
    const a = 2 * PI * (k + 0.7 * random()) / many, c = cos(a), s = sin(a), square = 1 / (Math.abs(c) ** (2 * corner) + Math.abs(s) ** (2 * corner)) ** (1 / (2 * corner)), out = square * (0.58 + 0.44 * random())
    return [0.5 * wide * out * c, -0.5 * long * out * s]
  })
  const high = round.map(([x, z]) => placed([x, thick / 2, z])), low = round.map(([x, z]) => placed([x * (0.86 + 0.2 * random()), -thick / 2, z * (0.86 + 0.2 * random())])), [above, below] = [placed([0, thick / 2, 0]), placed([0, -thick / 2, 0])]
  for (let k = 0; k < many; k++) {
    const q = (k + 1) % many
    pile.of(...top).face([above, high[k], high[q]], [[0, 0], round[k], round[q]])
    pile.of(...under).face([below, low[q], low[k]], [[0, 0], round[q], round[k]])
    pile.of(...rim).face([low[k], low[q], high[q], high[k]])
  }
}
/** a broken lump: a box with every corner knocked out of place by `rugged` of its size */
function lump(pile, random, w, h, d, rugged = 0.3) {
  const c = [], off = () => 1 - rugged * random() * 1.25
  for (const y of [-0.5, 0.5]) for (const [x, z] of [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) c.push(placed([x * w * off(), y * h * off(), z * d * off()]))
  for (const [q, r, s, t] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0]]) { pile.face([c[q], c[r], c[s]]); pile.face([c[q], c[s], c[t]]) }
}
const CUBE = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]
/** a broken boulder of wall: like a lump, but with its edges crumbled off and its faces broken up; its surface is drawn `finer` than life */
function boulder(pile, random, w, h, d, finer = 1) {
  const at = new Map(), size = [w, h, d], corner = q => {
    const key = 9 * q[0] + 3 * q[1] + q[2]
    if (!at.has(key)) {
      const out = Math.abs(q[0]) + Math.abs(q[1]) + Math.abs(q[2]), much = [0, 0.50, 0.43, 0.35][out] * (0.74 + 0.42 * random())
      at.set(key, placed(q.map((v, k) => (v * much + 0.10 * (random() - 0.5)) * size[k])))
    }
    return at.get(key)
  }
  for (const [axis, side] of CUBE) {
    const u = (axis + 1) % 3, v = (axis + 2) % 3
    for (const a of [-1, 0]) for (const b of [-1, 0]) {
      const spot = (x, y) => { const q = [0, 0, 0]; q[axis] = side; q[u] = x; q[v] = side * y; return q }
      const square = [spot(a, b), spot(a + 1, b), spot(a + 1, b + 1), spot(a, b + 1)], uv = square.map(q => [finer * (q[u] * size[u] + q[axis] * 0.37) / 2, finer * q[v] * size[v] / 2])
      const c = square.map(corner)
      for (const [q, r, s] of [[0, 1, 2], [0, 2, 3]]) pile.face([c[q], c[r], c[s]], [uv[q], uv[r], uv[s]])
    }
  }
}
/** one bent roof tile, whole or snapped off */
function rooftile(pile, long) {
  const ROUND = 4, high = 0.065, wide = 0.095, arc = Array.from({ length: ROUND + 1 }, (_, k) => { const a = PI * k / ROUND; return [wide * cos(a), high * sin(a)] })
  for (let k = 0; k < ROUND; k++) {
    const [ax, ay] = arc[k], [bx, by] = arc[k + 1], u = 0.05 * k
    const [near, far, farther, nearer] = [[ax, ay, long / 2], [ax, ay, -long / 2], [bx, by, -long / 2], [bx, by, long / 2]].map(placed), flat = [[u, 0], [u, long], [u + 0.05, long], [u + 0.05, 0]]
    pile.face([near, far, farther, nearer], flat)
    pile.face([nearer, farther, far, near], [...flat].reverse())
  }
}

/**
 * Builds, a little with every step, what is left of one house, made of what that house was made of. `cells` are the cells it stood on, `fallen(i, j)` whether it is down there, `heapAt(i, j)` how high its heap is,
 * `indoors(i, j)` how far inside the house that is, `aloft(i, j)` whether that lies on a floor that still holds, `mine(i, j)` and `built(i, j)` whether that cell is the house's own or any house's, `roomOver(i, j)` how much stands free above the heap, `corners` the house's own, in order, `whole` whether the small pieces are wanted too, `cell` how wide a cell is, `foot` how high the ground floor lies. `roofAt(i, j)` tells how high the roof is over a corner between cells where it does not simply rise by `pitch` from every wall.
 */
export function* buildDebris({ look, high, cells, bounds, fallen, heapAt, indoors, aloft, mine, built, groundAt, roomOver, corners, pitch, whole: complete, cell: CELL, foot: QUAY, buried = 0.2, roofAt }) {
  const { hue, bare, paint, seed, decay, stone } = look, body = new Pile(), loose = new Pile(), { i0, i1, j0, j1 } = bounds, across = i1 - i0 + 1 + 2 * SPILLS, down = j1 - j0 + 1 + 2 * SPILLS
  body.mark = loose.mark = LYING
  const heights = new Float32Array(across * down).fill(NaN), spread = new Float32Array(across * down).fill(-Infinity), jag = chance(Math.floor(seed * 9973) + 7), rough = Float32Array.from({ length: across * down }, () => jag() - 0.5)
  const everywhere = function* (visit) {
    for (let b = 0; b < down; b++) {
      for (let a = 0; a < across; a++) visit(b * across + a, i0 - SPILLS + a, j0 - SPILLS + b)
      yield
    }
  }
  const walled = new Uint8Array(across * down)
  yield* everywhere((o, i, j) => {
    if (mine(i, j) && fallen(i, j)) { heights[o] = heapAt(i, j); if (!aloft(i, j)) spread[o] = heights[o] }
    else walled[o] = built(i, j) && !mine(i, j) && !fallen(i, j) ? 1 : 0
  })
  const SIDE = STEEP * CELL, ACROSS = SIDE * Math.SQRT2
  for (let pass = 0; pass < 2; pass++) for (const way of [1, -1]) for (let n = 0; n < spread.length; n++) {
    const o = way > 0 ? n : spread.length - 1 - n, a = o % across
    if (walled[o] || heights[o] === heights[o] && spread[o] > -Infinity && heights[o] === spread[o]) continue
    const before = a - way >= 0 && a - way < across, after = a + way >= 0 && a + way < across, row = o - way * across, has = row >= 0 && row < spread.length
    spread[o] = max(spread[o], before ? spread[o - way] - SIDE : -Infinity, has ? spread[row] - SIDE : -Infinity, has && before ? spread[row - way] - ACROSS : -Infinity, has && after ? spread[row + way] - ACROSS : -Infinity)
  }
  yield* everywhere((o, i, j) => {
    const y = heights[o] === heights[o] ? heights[o] : spread[o], ground = built(i, j) ? buried : groundAt(i, j)
    heights[o] = y > ground - 2 * SIDE ? y + 0.30 * rough[o] : NaN
  })
  const index = new Int32Array(across * down).fill(-1), h = (a, b) => heights[min(max(b, 0), down - 1) * across + min(max(a, 0), across - 1)]
  body.of(RUBBLE, bare ? [0.42, 0.20, 0.12] : hue, seed, bare ? 0.1 : 0.9)
  for (let b = 0; b < down; b++) for (let a = 0; a < across; a++) {
    const y = h(a, b)
    if (Number.isNaN(y)) continue
    const slope = (to, from) => (Number.isNaN(to) ? y : to) - (Number.isNaN(from) ? y : from), nx = -slope(h(a + 1, b), h(a - 1, b)), nz = -slope(h(a, b + 1), h(a, b - 1)), long = hypot(nx, 2 * CELL, nz)
    const x = (i0 - SPILLS + a + 0.5) * CELL + 0.22 * rough[(b * across + a + 31) % rough.length], z = (j0 - SPILLS + b + 0.5) * CELL + 0.22 * rough[(b * across + a + 77) % rough.length]
    let about = 0, many = 0
    for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) { const other = h(a + u, b + v); if (other === other) { about += other; many++ } }
    index[b * across + a] = body.point([x, y, z], [nx / long, 2 * CELL / long, nz / long], x, z)
    body.tint[body.tint.length - 1] = 255 * min(max(0.18 + 1.1 * (about / many - y), 0), 0.75)
  }
  for (let b = 0; b < down - 1; b++) for (let a = 0; a < across - 1; a++) {
    const o = b * across + a, [q, r, s, t] = [index[o], index[o + 1], index[o + across], index[o + across + 1]]
    if (min(q, r, s, t) < 0) continue
    const ends = [heights[o], heights[o + 1], heights[o + across], heights[o + across + 1]]
    if (max(...ends) - min(...ends) > A_BROKEN_FLOOR) continue
    if ((a + b) % 2) body.index.push(q, s, r, r, s, t)
    else body.index.push(q, s, t, q, t, r)
  }

  const wall = bare ? [BRICK, [0.95, 0.86, 0.80], seed, decay] : [PLASTER, hue, seed, decay], tiles = [TILES, [1, 1, 1], seed, decay], within = [PLASTER, LIMED, seed, 0.5], brick = [BRICK, [0.92, 0.82, 0.76], seed, decay]
  const storeys = Math.max(Math.round((high - QUAY) / STOREY), 1)
  const often = share => random() < share, any = a => a * (random() - 0.5), timber = () => { const tone = 0.6 + 0.9 * random(); return OLD_TIMBER.map(v => v * tone) }
  let random
  yield* everywhere((o, i, j) => {
    const y = heights[o] - 0.02, own = mine(i, j) && fallen(i, j), a = o % across, b = floor(o / across)
    if (!(y > groundAt(i, j) - 0.3) || mine(i, j) && indoors(i, j) < THROUGH_A_WALL && (!fallen(i, j) || aloft(i, j))) return
    random = chance((i * 7919 + j * 104729 + floor(seed * 255)) >>> 0)
    const climbsX = (h(a + 1, b) - h(a - 1, b)) / (2 * CELL) || 0, climbsZ = (h(a, b + 1) - h(a, b - 1)) / (2 * CELL) || 0, flat = own && roomOver(i, j) < CLEAR_OF_HER ? 0.5 : 1, crowd = own ? 1 : 0.35
    const put = (up, pitch, yaw, roll) => {
      const u = random(), v = random()
      matrix.compose(at.set((i + u) * CELL, y + up + CELL * ((u - 0.5) * climbsX + (v - 0.5) * climbsZ), (j + v) * CELL), turn.setFromUnitVectors(UP, slopes.set(-climbsX, 1, -climbsZ).normalize()), whole)
      matrix.multiply(own_.makeRotationFromEuler(euler.set(pitch, yaw, roll, 'YXZ')))
    }
    const yaw = 2 * PI * random(), mortar = [RUBBLE, hue, random(), bare ? 0.1 : 0.9], starts = [body, loose].map(pile => pile.tint.length)
    if (often(crowd * (0.008 + 0.003 * storeys))) {
      const size = 0.6 + 1.9 * random() ** 2
      put(0.10 * flat * size, flat * any(1.7), yaw, flat * any(1.5) + (often(0.45) ? PI : 0))
      slab(body, random, size * (0.6 + 0.7 * random()), size, 0.30, { top: [wall[0], wall[1], random(), 0.9], under: mortar, rim: often(0.7) ? brick : mortar })
    }
    if (own && often(0.008)) {
      const size = 0.9 + 1.5 * random()
      put(0.10 * flat * size, flat * any(1.3), yaw, flat * any(1.3))
      slab(body, random, size, size * 1.15, 0.10, { top: tiles, under: [WOOD, OLD_TIMBER, seed, 0.9], rim: tiles })
    }
    if (often(crowd * (0.012 + 0.006 * storeys))) {
      const long = 0.9 + 3.6 * random() ** 1.3, thick = 0.11 + 0.10 * random()
      put(0.03 + 0.16 * flat * long * random(), 0, yaw, flat * any(1.0))
      body.of(WOOD, timber(), random(), 0.9)
      lump(body, random, long, thick, thick * (0.7 + 0.3 * random()), 0.16)
    }
    if (own && often(0.010 * storeys)) for (let k = 0; k < 4; k++) { put(0.05 + 0.05 * k, flat * any(0.9), yaw + any(1.1), flat * any(0.9)); body.of(WOOD, timber(), random(), 0.8); lump(body, random, 0.16, 0.028, 0.5 + 1.6 * random() ** 1.5, 0.12) }
    if (often(0.46 * (own ? 1 : 0.8))) {
      const size = 0.20 + 0.50 * random() ** 2.4
      put(0.02, any(3), yaw, any(3))
      body.of(...(often(0.62) ? mortar : brick))
      boulder(body, random, size * (0.9 + 0.8 * random()), size * (0.6 + 0.4 * random()), size * 1.1, body.kind === RUBBLE ? 2.6 : 1)
    }
    if (complete) {
      if (often(0.02)) { put(0.06, any(1.6), yaw, any(1.4)); loose.of(WOOD, paint.map(c => 0.7 * c + 0.03), random(), 0.9); lump(loose, random, 0.40 * (0.5 + 0.5 * random()), 0.04, 0.3 + 0.9 * random(), 0.12) }
      if (often(stone ? 0.05 : 0.03)) { put(0.04, any(1.6), yaw, any(1.4)); loose.of(STONE, ISTRIAN, random(), 0.8); lump(loose, random, 0.3 + 0.7 * random(), 0.17, 0.22, 0.14) }
      for (let k = 0; k < 3; k++) if (often(0.62)) { put(0.02 + 0.04 * random(), any(2.6), 6.28 * random(), any(2.6)); loose.of(BRICK, brick[1].map(c => c * (0.6 + 0.5 * random())), random(), 0.8); lump(loose, random, 0.25 * (often(0.35) ? 1 : 0.35 + 0.45 * random()), 0.06, 0.12, 0.16) }
      for (let k = 0; k < 6; k++) if (often(0.75)) {
        const size = 0.06 + 0.17 * random() ** 1.8
        put(0.01, any(3), 6.28 * random(), any(3))
        loose.of(...(often(0.5) ? mortar : often(0.55) ? [PLASTER, (often(0.6) ? hue : LIMED).map(c => 0.8 * c), random(), 0.7] : brick))
        lump(loose, random, size * (1 + random()), size * (0.35 + 0.5 * random()), size, 0.42)
      }
      if (often(0.10)) {
        const many = 2 + floor(7 * random()), lies = any(1.2)
        for (let k = 0; k < many; k++) { put(0.04 + 0.035 * random(), flat * any(0.9), yaw + any(0.9), lies + any(1.1) + (often(0.4) ? PI : 0)); loose.of(TILES, tiles[1], random(), decay); rooftile(loose, 0.42 * (often(0.4) ? 1 : 0.35 + 0.5 * random())) }
      }
    }
    ;[body, loose].forEach((pile, n) => { for (let at = starts[n]; at < pile.tint.length; at += 4) pile.tint[at + 3] = 255 * 0.62 * (1 - min(max((pile.position[at / 4 * 3 + 1] - y - 0.02) / 0.22 + 0.25, 0), 1)) })
  })

  body.mark = INSIDE
  const standing = new Set(), key = (i, j) => (j - j0) * across + i - i0
  for (const [i, j] of cells) if (!fallen(i, j)) standing.add(key(i, j))
  const beside = (i, j) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([u, v]) => mine(i + u, j + v) && fallen(i + u, j + v))
  for (const [i, j] of cells) {
    const over = standing.has(key(i, j)) ? Infinity : aloft(i, j) ? heapAt(i, j) : 0
    if (!over || indoors(i, j) < WALL) continue
    if (i === i0 || j % 8 === 0) yield
    const random = chance((i * 6151 + j * 3571) >>> 0), x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL, broken = beside(i, j)
    for (let s = 1; s <= storeys; s++) {
      const y = min(QUAY + s * STOREY, high - 0.12)
      if (y > over || over === Infinity && broken && random() < 0.35) continue
      body.of(WOOD, BOARDS, seed, 0.6).face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]])
      body.of(PLASTER, LIMED, seed, 0.4).face([[x0, y - 0.24, z0], [x1, y - 0.24, z0], [x1, y - 0.24, z1], [x0, y - 0.24, z1]])
      if (!broken) continue
      body.of(WOOD, OLD_TIMBER, seed, 0.8).box(x0, y - 0.24, z0, x1, y, z1, { bottom: false })
      if (i % 2) body.box(x0 + 0.3, y - 0.22, z0 - 0.5 * random(), x0 + 0.44, y - 0.06, z1 + 0.5 * random())
    }
  }
  if (pitch || roofAt) {
    const under = (i, j) => {
      if (roofAt) return roofAt(i, j) - ROOF_THICK
      let deep = 0, many = 0
      for (const [u, v] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (mine(i + u, j + v)) { deep += min(indoors(i + u, j + v), 4); many++ }
      return high + pitch * deep / many - ROOF_THICK
    }
    for (const [i, j] of cells) {
      if (!standing.has(key(i, j)) || indoors(i, j) < WALL) continue
      if (i === i0 || j % 8 === 0) yield
      const x0 = i * CELL, x1 = x0 + CELL, z0 = j * CELL, z1 = z0 + CELL
      body.of(WOOD, OLD_TIMBER, seed, 0.8).face([[x0, under(i, j), z0], [x1, under(i + 1, j), z0], [x1, under(i + 1, j + 1), z1], [x0, under(i, j + 1), z1]])
      if (i % 2) body.face([[x0, under(i, j) - 0.16, z0], [x0 + 0.12, under(i, j) - 0.16, z0], [x0 + 0.12, under(i, j + 1) - 0.16, z1], [x0, under(i, j + 1) - 0.16, z1]])
      if (i % 2) for (const [x, turned] of [[x0, false], [x0 + 0.12, true]]) {
        const side = [[x, under(i, j) - 0.16, z0], [x, under(i, j + 1) - 0.16, z1], [x, under(i, j + 1), z1], [x, under(i, j), z0]]
        body.face(turned ? side.reverse() : side)
      }
    }
  }
  const middle = corners.reduce(([x, z], c) => [x + c[0] / corners.length, z + c[1] / corners.length], [0, 0])
  corners.forEach(([ax, az], k) => {
    const [bx, bz] = corners[(k + 1) % corners.length], long = hypot(bx - ax, bz - az), many = Math.ceil(long / CELL), ux = (bx - ax) / long, uz = (bz - az) / long, side = (middle[0] - ax) * -uz + (middle[1] - az) * ux > 0 ? 1 : -1, nx = -uz * side, nz = ux * side
    for (let n = 0; n < many; n++) {
      const a = n / many * long, b = (n + 1) / many * long, x = ax + ux * (a + b) / 2 + 0.8 * nx, z = az + uz * (a + b) / 2 + 0.8 * nz, i = floor(x / CELL), j = floor(z / CELL)
      if (!standing.has(key(i, j))) continue
      const at = (along, y) => [ax + ux * along + WALL * nx, y, az + uz * along + WALL * nz], face = [at(a, 0.2), at(b, 0.2), at(b, high - 0.1), at(a, high - 0.1)]
      body.of(PLASTER, LIMED, seed, 0.35).face(side > 0 ? face : face.reverse())
    }
  })
  const made = []
  for (const pile of [body, loose]) {
    yield
    made.push(pile.index.length ? pile.geometry() : null)
  }
  return made
}
