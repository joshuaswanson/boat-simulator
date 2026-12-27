const CELL = 0.065, NX = 60, NY = 20, NZ = 30, X0 = -0.39, Y0 = -0.13, Z0 = -0.975
const CELLS = NX * NY * NZ, ROW = NX, SLICE = NX * NY
const PER_CELL = 8, DROP = CELL ** 3 / PER_CELL, MOST = 64000
const LIVELY = 0.93, SWEEPS = 36, OVER = 1.88, FASTEST = 7
const AIR = 0, FLUID = 1, SEA = 2
const FINE = CELL / 1.5, MX = NX * 1.5 + 1, MY = NY * 1.5 + 1, MZ = NZ * 1.5 + 1, NODES = MX * MY * MZ, MROW = MX, MSLICE = MX * MY
const REACH = 0.078, SURFACE = 0.38
const POCKET = 14, MARGIN = 3
const TEARS = 0.36, MOST_TORN = 7000
const HEART = [1.5, 0.27, 0]
const LONGEST_STEP = 1 / 38, WEIR = 1.77, GATES = 16, BRIMFUL = 0.05

const clamp = (v, a, b) => v < a ? a : v > b ? b : v
const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

export function createTank({ length, bottom, top, columns, rows, half, rail, floor, stations }) {
  const halfAt = (x, y) => {
    const u = clamp(x / length, 0, 0.99999) * (columns - 1), v = clamp((y - bottom) / (top - bottom), 0, 0.99999) * (rows - 1), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * columns + i
    return (half[o] * (1 - a) + half[o + 1] * a) * (1 - b) + (half[o + columns] * (1 - a) + half[o + columns + 1] * a) * b
  }
  const railAt = x => { const u = clamp(x / length, 0, 0.99999) * (columns - 1), i = u | 0; return rail[i] + (rail[i + 1] - rail[i]) * (u - i) }
  const floorAt = (x, z) => {
    const u = clamp((x - floor.start) / floor.cell, 0, floor.columns - 1.001), v = clamp(z / floor.cell + (floor.rows - 1) / 2, 0, floor.rows - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * floor.columns + i, f = floor.heights
    return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + floor.columns] * (1 - a) + f[o + floor.columns + 1] * a) * b
  }
  const within = (x, y, z) => x > 0 && x < length && y < railAt(x) && Math.abs(z) < halfAt(x, y)
  const over = (x, z) => x > 0 && x < length && Math.abs(z) < halfAt(x, railAt(x))

  const space = new Float32Array(CELLS), held = new Uint8Array(CELLS), brim = new Uint8Array(CELLS), edge = new Uint8Array(CELLS), above = new Uint8Array(CELLS), station = new Int16Array(CELLS).fill(-1)
  const openX = new Uint8Array(CELLS), openY = new Uint8Array(CELLS), openZ = new Uint8Array(CELLS)
  const centre = c => [X0 + (c % NX + 0.5) * CELL, Y0 + ((c / NX | 0) % NY + 0.5) * CELL, Z0 + ((c / SLICE | 0) + 0.5) * CELL]
  const CENTRE = new Float32Array(CELLS * 3)
  for (let c = 0; c < CELLS; c++) CENTRE.set(centre(c), c * 3)
  let capacity = 0
  for (let c = 0; c < CELLS; c++) {
    const i = c % NX, j = (c / NX | 0) % NY, k = c / SLICE | 0, [x, y, z] = centre(c)
    edge[c] = i === 0 || j === 0 || k === 0 || i === NX - 1 || j === NY - 1 || k === NZ - 1 ? 1 : 0
    let n = 0
    for (let s = 0; s < 64; s++) if (within(x + ((s & 3) - 1.5) * CELL / 4, y + ((s >> 2 & 3) - 1.5) * CELL / 4, z + ((s >> 4) - 1.5) * CELL / 4)) n++
    above[c] = y > railAt(x) ? 1 : 0
    held[c] = n > 5 && !above[c] ? 1 : 0
    space[c] = held[c] ? Math.max(n / 64, 0.15) : 1
    if (!held[c]) continue
    capacity += n / 64 * CELL ** 3
    let nearest = Infinity
    stations.forEach((s, m) => { const d = (s.x - x) ** 2 + 4 * (s.y - y) ** 2 + (s.z - z) ** 2; if (d < nearest) { nearest = d; station[c] = m } })
  }
  const passable = (a, b) => {
    if (held[a] === held[b]) return 1
    const [x, , z] = centre(held[a] ? b : a)
    return above[held[a] ? b : a] && over(x, z) ? 1 : 0
  }
  for (let c = 0; c < CELLS; c++) {
    if (c % NX) openX[c] = passable(c, c - 1)
    if ((c / NX | 0) % NY) openY[c] = passable(c, c - ROW)
    if (c >= SLICE) openZ[c] = passable(c, c - SLICE)
  }
  for (let c = 0; c < CELLS; c++) if (held[c] && !edge[c]) for (const [d, open] of [[1, openX[c + 1]], [-1, openX[c]], [ROW, openY[c + ROW]], [-ROW, openY[c]], [SLICE, openZ[c + SLICE]], [-SLICE, openZ[c]]]) if (open && !held[c + d]) brim[c + d] = 1
  {
    const was = brim.slice()
    for (let c = 0; c < CELLS; c++) if (!edge[c] && !held[c] && above[c] && !was[c]) for (const d of [1, -1, ROW, -ROW, SLICE, -SLICE]) if (was[c + d]) brim[c] = 1
  }
  const room = new Float32Array(stations.length)
  for (let c = 0; c < CELLS; c++) if (held[c]) room[station[c]] += space[c] * CELL ** 3

  const px = new Float32Array(MOST), py = new Float32Array(MOST), pz = new Float32Array(MOST), vx = new Float32Array(MOST), vy = new Float32Array(MOST), vz = new Float32Array(MOST), white = new Float32Array(MOST), inside = new Uint8Array(MOST), ofSea = new Uint8Array(MOST), home = new Int32Array(MOST)
  let n = 0
  const u = new Float32Array(CELLS), v = new Float32Array(CELLS), w = new Float32Array(CELLS), uWas = new Float32Array(CELLS), vWas = new Float32Array(CELLS), wWas = new Float32Array(CELLS), mu = new Float32Array(CELLS), mv = new Float32Array(CELLS), mw = new Float32Array(CELLS)
  const kind = new Uint8Array(CELLS), count = new Uint16Array(CELLS), pressure = new Float32Array(CELLS), depth = new Float32Array(CELLS), load = new Float32Array(stations.length)
  const wet = [new Int32Array(CELLS), new Int32Array(CELLS)], wets = [0, 0], push = new Float32Array(CELLS)
  let pocket = 0, trapped = 0, seed = 1
  const random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }

  function add(x, y, z, a, b, c, froth, fromSea = 0) {
    if (n === MOST) return
    ofSea[n] = fromSea
    px[n] = x; py[n] = y; pz[n] = z; vx[n] = a; vy[n] = b; vz[n] = c; white[n] = froth
    inside[n++] = within(x, y, z) ? 1 : 0
  }
  function remove(p) {
    n--
    px[p] = px[n]; py[p] = py[n]; pz[p] = pz[n]; vx[p] = vx[n]; vy[p] = vy[n]; vz[p] = vz[n]; white[p] = white[n]; inside[p] = inside[n]; ofSea[p] = ofSea[n]; home[p] = home[n]
  }

  function sound({ frame: m, sea }) {
    const { x, z, step, across, levels } = sea
    for (let k = 0, c = 0; k < NZ; k++) for (let j = 0; j < NY; j++) {
      const by = Y0 + (j + 0.5) * CELL, bz = Z0 + (k + 0.5) * CELL, bx = X0 + 0.5 * CELL
      let wx = m[0] * bx + m[4] * by + m[8] * bz + m[12], wy = m[1] * bx + m[5] * by + m[9] * bz + m[13], wz = m[2] * bx + m[6] * by + m[10] * bz + m[14]
      for (let i = 0; i < NX; i++, c++) {
        const a = clamp((wx - x) / step, 0, across - 1.001), b = clamp((wz - z) / step, 0, across - 1.001), p = a | 0, q = b | 0, f = a - p, g = b - q, o = q * across + p
        depth[c] = (levels[o] * (1 - f) + levels[o + 1] * f) * (1 - g) + (levels[o + across] * (1 - f) + levels[o + across + 1] * f) * g - wy
        wx += m[0] * CELL; wy += m[1] * CELL; wz += m[2] * CELL
      }
    }
  }
  const cellOf = (x, y, z) => {
    const i = Math.floor((x - X0) / CELL), j = Math.floor((y - Y0) / CELL), k = Math.floor((z - Z0) / CELL)
    return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k)
  }

  const allowance = new Float32Array(GATES * 2 + 1)
  const gateAt = (x, z) => x < 0.08 ? GATES * 2 : clamp(x / length * GATES | 0, 0, GATES - 1) + (z > 0 ? GATES : 0)
  const inflow = (head, across) => head > 0 ? WEIR * head ** 1.5 + head * Math.max(across, 0) : 0
  function openGates(dt, { frame, sea, stream }) {
    for (let g = 0; g < allowance.length; g++) {
      const stern = g === GATES * 2, side = g < GATES ? -1 : 1, x = stern ? 0.01 : length * (g % GATES + 0.5) / GATES, y = railAt(x), beam = halfAt(x, y)
      const head = stern ? headAt(x, y, 0, frame, sea) : headAt(x, y, side * beam, frame, sea), rate = stern ? 2 * beam * inflow(head, stream[0]) : length / GATES * inflow(head, -side * stream[2])
      allowance[g] = rate ? Math.min(allowance[g] + rate * dt / DROP, Math.max(rate * BRIMFUL / DROP, 1)) : 0
    }
  }
  function headAt(x, y, z, m, { x: x0, z: z0, step, across, levels }) {
    const a = clamp((m[0] * x + m[4] * y + m[8] * z + m[12] - x0) / step, 0, across - 1.001), b = clamp((m[2] * x + m[6] * y + m[10] * z + m[14] - z0) / step, 0, across - 1.001), p = a | 0, q = b | 0, f = a - p, g = b - q, o = q * across + p
    return (levels[o] * (1 - f) + levels[o + 1] * f) * (1 - g) + (levels[o + across] * (1 - f) + levels[o + across + 1] * f) * g - (m[1] * x + m[5] * y + m[9] * z + m[13])
  }

  function move(dt, { gravity: g, spin: s, twist: t }, report) {
    for (let p = 0; p < n; p++) {
      const x = px[p], y = py[p], z = pz[p], rx = x - HEART[0], ry = y - HEART[1], rz = z - HEART[2]
      const cx = s[1] * rz - s[2] * ry + 2 * vx[p], cy = s[2] * rx - s[0] * rz + 2 * vy[p], cz = s[0] * ry - s[1] * rx + 2 * vz[p]
      let a = vx[p] + dt * (g[0] - (s[1] * cz - s[2] * cy) - (t[1] * rz - t[2] * ry)), b = vy[p] + dt * (g[1] - (s[2] * cx - s[0] * cz) - (t[2] * rx - t[0] * rz)), c = vz[p] + dt * (g[2] - (s[0] * cy - s[1] * cx) - (t[0] * ry - t[1] * rx))
      const fast = Math.sqrt(a * a + b * b + c * c)
      if (fast > FASTEST) { const k = FASTEST / fast; a *= k; b *= k; c *= k }
      let qx = x + a * dt, qy = y + b * dt, qz = z + c * dt
      if (inside[p]) {
        const sill = railAt(qx), beam = halfAt(qx, Math.min(qy, sill)) - 0.006
        if (qy > sill && qx > 0 && qx < length && Math.abs(qz) < beam + 0.012) inside[p] = 0
        else {
          if (qx < 0.012) { qx = 0.012; if (a < 0) a = 0 }
          if (qx > length - 0.03) { qx = length - 0.03; if (a > 0) a = 0 }
          const low = floorAt(qx, qz) + 0.006, wide = halfAt(qx, qy) - 0.006, dz = Math.abs(qz) - wide, dy = low - qy
          if (dz > 0 || dy > 0) {
            const side = Math.sign(qz) || 1
            if (dy <= 0 || dz > 0 && dz < dy && wide > 0.02) { qz = side * Math.max(wide, 0); const out = c * side; if (out > 0) c = 0 }
            else {
              const e = 0.02, sx = (floorAt(qx + e, qz) - floorAt(qx - e, qz)) / (2 * e), sz = (floorAt(qx, qz + e) - floorAt(qx, qz - e)) / (2 * e), inv = 1 / Math.sqrt(1 + sx * sx + sz * sz), into = (b - sx * a - sz * c) * inv
              qy = low
              if (into < 0) { a += sx * into * inv; b -= into * inv; c += sz * into * inv }
            }
            const grip = 1 - 0.5 * dt
            a *= grip; b *= grip; c *= grip
          }
        }
      } else if (within(qx, qy, qz)) {
        if (y >= railAt(x) - 0.004 || qy >= railAt(qx) - 0.03) {
          if (ofSea[p]) {
            const gate = gateAt(qx, qz)
            if (allowance[gate] < 1) { remove(p--); continue }
            allowance[gate]--
            ofSea[p] = 0
          }
          inside[p] = 1
        }
        else { const side = Math.sign(qz) || 1; qz = side * (halfAt(qx, qy) + 0.03); if (c * side < 0) c = 0 }
      }
      px[p] = qx; py[p] = qy; pz[p] = qz; vx[p] = a; vy[p] = b; vz[p] = c
    }
    for (let p = 0; p < n; p++) {
      let c = cellOf(px[p], py[p], pz[p])
      if (c >= 0 && !inside[p] && depth[c] > 0 && !brim[c] || c < 0 && (Math.abs(px[p] - 1.5) > 4 || Math.abs(pz[p]) > 3.5 || Math.abs(py[p]) > 3 || under(px[p], py[p], pz[p], report.env))) {
        report.fell.push(px[p], py[p], pz[p], Math.hypot(vx[p], vy[p], vz[p]))
        remove(p--)
        continue
      }
      home[p] = c
    }
  }
  function under(x, y, z, { frame: m, sea }) {
    const wx = m[0] * x + m[4] * y + m[8] * z + m[12], wy = m[1] * x + m[5] * y + m[9] * z + m[13], wz = m[2] * x + m[6] * y + m[10] * z + m[14]
    const i = clamp(Math.round((wx - sea.x) / sea.step), 0, sea.across - 1), k = clamp(Math.round((wz - sea.z) / sea.step), 0, sea.across - 1)
    return wy < sea.levels[k * sea.across + i]
  }

  function sort({ stream }) {
    count.fill(0)
    for (let p = 0; p < n; p++) if (home[p] >= 0) count[home[p]]++
    wets[0] = wets[1] = 0
    for (let c = 0; c < CELLS; c++) {
      const sunk = !held[c] && depth[c] > 0
      if (sunk && brim[c]) {
        const i = c % NX, j = (c / NX | 0) % NY, k = c / SLICE | 0
        for (let m = count[c]; m < PER_CELL; m++) {
          const x = X0 + (i + random()) * CELL, y = Y0 + (j + random()) * CELL, z = Z0 + (k + random()) * CELL
          if (within(x, y, z)) continue
          add(x, y, z, stream[0], stream[1], stream[2], 0.15, 1)
          home[n - 1] = c
          count[c]++
        }
      }
      if (sunk) kind[c] = SEA
      else if (count[c] && !edge[c]) { kind[c] = FLUID; const odd = (c % NX + (c / NX | 0) % NY + (c / SLICE | 0)) & 1; wet[odd][wets[odd]++] = c }
      else kind[c] = AIR
    }
    for (let p = 0; p < n; p++) if (home[p] >= 0 && kind[home[p]] === SEA && count[home[p]] > PER_CELL + 3) { count[home[p]]--; remove(p--) }
  }

  function gather(field, mass, from, ox, oy, oz) {
    field.fill(0)
    mass.fill(0)
    for (let p = 0; p < n; p++) {
      const x = (px[p] - X0) / CELL - ox, y = (py[p] - Y0) / CELL - oy, z = (pz[p] - Z0) / CELL - oz, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
      if (i < 0 || j < 0 || k < 0 || i > NX - 2 || j > NY - 2 || k > NZ - 2) continue
      const a = x - i, b = y - j, c = z - k, o = i + NX * (j + NY * k), value = from[p], A = 1 - a, B = 1 - b, C = 1 - c
      const w0 = A * B * C, w1 = a * B * C, w2 = A * b * C, w3 = a * b * C, w4 = A * B * c, w5 = a * B * c, w6 = A * b * c, w7 = a * b * c, q = o + SLICE
      field[o] += w0 * value; field[o + 1] += w1 * value; field[o + ROW] += w2 * value; field[o + ROW + 1] += w3 * value
      field[q] += w4 * value; field[q + 1] += w5 * value; field[q + ROW] += w6 * value; field[q + ROW + 1] += w7 * value
      mass[o] += w0; mass[o + 1] += w1; mass[o + ROW] += w2; mass[o + ROW + 1] += w3
      mass[q] += w4; mass[q + 1] += w5; mass[q + ROW] += w6; mass[q + ROW + 1] += w7
    }
    for (let c = 0; c < CELLS; c++) if (mass[c] > 1e-6) field[c] /= mass[c]
  }

  function solve(dt, { gravity: g }) {
    const pull = Math.hypot(g[0], g[1], g[2]), scale = CELL / dt
    for (let c = 0; c < CELLS; c++) if (kind[c] === SEA) pressure[c] = Math.min(depth[c], 1.5) * Math.min(pull, 14) * dt / CELL
    else if (kind[c] === AIR) pressure[c] = held[c] ? pocket * dt / CELL : 0
    for (const list of [0, 1]) for (let q = 0; q < wets[list]; q++) {
      const c = wet[list][q], full = count[c] / (PER_CELL * space[c])
      let flux = 0
      if (openX[c]) flux -= u[c]; else u[c] = 0
      if (openX[c + 1]) flux += u[c + 1]; else u[c + 1] = 0
      if (openY[c]) flux -= v[c]; else v[c] = 0
      if (openY[c + ROW]) flux += v[c + ROW]; else v[c + ROW] = 0
      if (openZ[c]) flux -= w[c]; else w[c] = 0
      if (openZ[c + SLICE]) flux += w[c + SLICE]; else w[c + SLICE] = 0
      push[c] = -flux + (full > 1.05 ? Math.min(full - 1.05, 1.5) * scale * 0.12 : 0)
    }
    for (let sweep = 0; sweep < SWEEPS; sweep++) for (const list of [0, 1]) for (let q = 0; q < wets[list]; q++) {
      const c = wet[list][q], a = openX[c], b = openX[c + 1], d = openY[c], e = openY[c + ROW], f = openZ[c], h = openZ[c + SLICE], ways = a + b + d + e + f + h
      if (!ways) continue
      const around = a * pressure[c - 1] + b * pressure[c + 1] + d * pressure[c - ROW] + e * pressure[c + ROW] + f * pressure[c - SLICE] + h * pressure[c + SLICE]
      const next = pressure[c] + OVER * ((around + push[c]) / ways - pressure[c])
      pressure[c] = next > 0 ? next : 0
    }
    for (let c = SLICE; c < CELLS; c++) {
      const here = kind[c], meets = other => here === FLUID || other === FLUID || here + other === SEA && here !== other
      if (openX[c] && meets(kind[c - 1])) u[c] += pressure[c - 1] - pressure[c]
      if (openY[c] && meets(kind[c - ROW])) v[c] += pressure[c - ROW] - pressure[c]
      if (openZ[c] && meets(kind[c - SLICE])) w[c] += pressure[c - SLICE] - pressure[c]
    }
  }

  function spread(field, mass) {
    for (const list of [0, 1]) for (let q = 0; q < wets[list]; q++) for (const d of [1, -1, ROW, -ROW, SLICE, -SLICE]) {
      const c = wet[list][q] + d
      if (mass[c] > 1e-6 || c < SLICE || c >= CELLS - SLICE) continue
      let sum = 0, m = 0
      for (const e of [1, -1, ROW, -ROW, SLICE, -SLICE]) if (mass[c + e] > 1e-6) { sum += field[c + e]; m++ }
      if (m) field[c] = sum / m
    }
  }

  function scatter(field, was, mass, to, ox, oy, oz) {
    for (let p = 0; p < n; p++) {
      const x = (px[p] - X0) / CELL - ox, y = (py[p] - Y0) / CELL - oy, z = (pz[p] - Z0) / CELL - oz, i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
      if (i < 0 || j < 0 || k < 0 || i > NX - 2 || j > NY - 2 || k > NZ - 2) continue
      const a = x - i, b = y - j, c = z - k, o = i + NX * (j + NY * k), q = o + SLICE, A = 1 - a, B = 1 - b, C = 1 - c
      const w0 = A * B * C, w1 = a * B * C, w2 = A * b * C, w3 = a * b * C, w4 = A * B * c, w5 = a * B * c, w6 = A * b * c, w7 = a * b * c
      const now = w0 * field[o] + w1 * field[o + 1] + w2 * field[o + ROW] + w3 * field[o + ROW + 1] + w4 * field[q] + w5 * field[q + 1] + w6 * field[q + ROW] + w7 * field[q + ROW + 1]
      const old = w0 * was[o] + w1 * was[o + 1] + w2 * was[o + ROW] + w3 * was[o + ROW + 1] + w4 * was[q] + w5 * was[q + 1] + w6 * was[q + ROW] + w7 * was[q + ROW + 1]
      to[p] = now + LIVELY * (to[p] - old)
    }
  }

  function stir(dt, { stream }) {
    for (let p = 0; p < n; p++) {
      const c = home[p], alone = c < 0 || count[c] < 3 && kind[c] !== SEA, fast = Math.abs(vx[p]) + Math.abs(vy[p]) + Math.abs(vz[p])
      white[p] = clamp(white[p] + dt * ((alone ? 2.5 : 0) + (fast > 2.2 ? 1.3 * (fast - 2.2) : 0) - 0.8), 0, 1)
      if (c >= 0 && kind[c] === SEA) { const k = 6 * dt; vx[p] += (stream[0] - vx[p]) * k; vy[p] += (stream[1] - vy[p]) * k; vz[p] += (stream[2] - vz[p]) * k }
    }
  }

  let owedRain = 0, owedLeak = 0, owedBail = 0
  function trade(dt, { rain = 0, leak = 0, bail = 0, up }) {
    for (owedRain += rain * dt / DROP; owedRain > 1; owedRain--) {
      const x = 0.15 + random() * (length - 0.5), z = (random() * 2 - 1) * halfAt(x, 0.4) * 0.9
      add(x, railAt(x) - 0.03, z, 0, -1, 0, 0.1)
    }
    for (owedLeak = Math.min(owedLeak + leak * dt / DROP, 900); owedLeak > 1; owedLeak--) {
      const x = 0.3 + random() * 2.2, z = (random() * 2 - 1) * 0.35
      add(x, floorAt(x, z) + 0.012, z, 0.4 * (random() - 0.5), 1.6 * random(), 0.4 * (random() - 0.5), 0.7)
    }
    owedBail += bail * dt / DROP
    for (let tries = 0; owedBail > 1 && tries < 60 && n; tries++) {
      const p = Math.floor(random() * n)
      if (inside[p]) { remove(p); owedBail-- }
    }
    if (owedBail > 1) owedBail = 0
  }

  function breathe({ frame: m, sea, up, leak }) {
    let sealed = up < -0.2 && !leak
    for (let i = 0; sealed && i <= 8; i++) for (const side of [-1, 1]) {
      const x = length * (0.02 + 0.94 * i / 8), y = railAt(x), z = side * halfAt(x, y)
      if (!under(x, y + 0.01, z, { frame: m, sea })) sealed = false
    }
    let free = capacity - volume()
    if (!sealed) { trapped = 0; pocket *= 0.7; return }
    free = Math.max(free, 0.02 * capacity)
    if (!trapped) trapped = free
    pocket += (clamp(POCKET * (trapped / free - 1), 0, 9) - pocket) * 0.25
  }
  function volume() {
    let held_ = 0
    for (let p = 0; p < n; p++) held_ += inside[p]
    return Math.min(held_ * DROP, capacity)
  }

  const ink = new Float32Array(NODES), foam = new Float32Array(NODES), volumeOf = new Float32Array(NODES), pale = new Float32Array(NODES), rough = new Float32Array(NODES)
  const ROWS = MY * MZ, first = new Int16Array(ROWS), last = new Int16Array(ROWS), start = new Int16Array(ROWS), end = new Int16Array(ROWS)
  const touch = (row, from, to) => { if (from < first[row]) first[row] = from; if (to > last[row]) last[row] = to }
  function widen() {
    start.fill(MX)
    end.fill(-1)
    for (let k = 0; k < MZ; k++) for (let j = 0; j < MY; j++) {
      const row = j + MY * k
      if (last[row] < 0) continue
      const from = Math.max(first[row] - MARGIN, 0), to = Math.min(last[row] + MARGIN, MX - 1)
      for (let c = Math.max(k - MARGIN, 0); c <= Math.min(k + MARGIN, MZ - 1); c++) for (let b = Math.max(j - MARGIN, 0); b <= Math.min(j + MARGIN, MY - 1); b++) {
        const near = b + MY * c
        if (from < start[near]) start[near] = from
        if (to > end[near]) end[near] = to
      }
    }
  }
  const SPREAD = REACH / FINE, WITHIN = SPREAD * SPREAD
  const splat = (x, y, z, amount, froth) => {
    const a = (x - X0) / FINE, b = (y - Y0) / FINE, c = (z - Z0) / FINE
    const j0 = Math.max(Math.ceil(b - SPREAD), 0), j1 = Math.min(Math.floor(b + SPREAD), MY - 1), k0 = Math.max(Math.ceil(c - SPREAD), 0), k1 = Math.min(Math.floor(c + SPREAD), MZ - 1)
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      const left = WITHIN - (j - b) * (j - b) - (k - c) * (k - c)
      if (left <= 0) continue
      const chord = Math.sqrt(left), from = Math.max(Math.ceil(a - chord), 0), to = Math.min(Math.floor(a + chord), MX - 1), row = j + MY * k
      if (from > to) continue
      if (from < first[row]) first[row] = from
      if (to > last[row]) last[row] = to
      for (let i = from, o = from + MX * row; i <= to; i++, o++) {
        const r = (left - (i - a) * (i - a)) / WITHIN, w = r * r * r * amount
        ink[o] += w
        foam[o] += w * froth
      }
    }
  }
  const share = 1 / (64 * Math.PI / 315 * REACH ** 3) * DROP
  {
    const step = CELL / 4
    for (let k = 0; k < NZ * 4; k++) for (let j = 0; j < NY * 4; j++) for (let i = 0; i < NX * 4; i++) {
      const x = X0 + (i + 0.5) * step, y = Y0 + (j + 0.5) * step, z = Z0 + (k + 0.5) * step
      if (y > railAt(x) || !(x > -0.03 && x < length + 0.03) || within(x, y, z)) splat(x, y, z, step ** 3 / DROP * share, 0)
    }
    for (let o = 0; o < NODES; o++) volumeOf[o] = Math.max(ink[o], 0.16)
  }

  const vertexAt = new Int32Array(NODES), MOST_CORNERS = 40000
  const spot = new Float32Array(MOST_CORNERS * 3), facing = new Float32Array(MOST_CORNERS * 3), body = new Float32Array(MOST_CORNERS * 3), triangles = new Uint32Array(MOST_CORNERS * 6)
  const CORNERS = Int32Array.of(0, 1, MROW, MROW + 1, MSLICE, MSLICE + 1, MSLICE + MROW, MSLICE + MROW + 1)
  const EDGES = Uint8Array.of(0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7)
  const cellOfNode = new Int32Array(NODES)
  for (let k = 0, o = 0; k < MZ; k++) for (let j = 0; j < MY; j++) for (let i = 0; i < MX; i++, o++) cellOfNode[o] = Math.min(i / 1.5 | 0, NX - 1) + NX * (Math.min(j / 1.5 | 0, NY - 1) + NY * Math.min(k / 1.5 | 0, NZ - 1))
  const deep = new Uint8Array(CELLS), deeper = new Uint8Array(CELLS)
  function sink() {
    for (let c = 0; c < CELLS; c++) deep[c] = !edge[c] && count[c] >= 4 * space[c] ? 1 : 0
    for (const [from, to] of [[deep, deeper], [deeper, deep]]) for (let c = SLICE; c < CELLS - SLICE; c++) {
      if (!from[c]) { to[c] = 0; continue }
      const solid = (d, open) => !open || from[c + d]
      to[c] = solid(1, openX[c + 1]) && solid(-1, openX[c]) && solid(ROW, openY[c + ROW]) && solid(-ROW, openY[c]) && solid(SLICE, openZ[c + SLICE]) && solid(-SLICE, openZ[c]) ? 1 : 0
    }
  }
  function thickness(x, y, z, a, b, c) {
    for (let m = 1; m < 9; m++) {
      const i = Math.round((x - a * m * FINE - X0) / FINE), j = Math.round((y - b * m * FINE - Y0) / FINE), k = Math.round((z - c * m * FINE - Z0) / FINE)
      if (i < 0 || j < 0 || k < 0 || i >= MX || j >= MY || k >= MZ || ink[i + MX * (j + MY * k)] <= 0) return m * FINE
    }
    return 9 * FINE
  }
  function sunkAt(x, y, z) {
    const i = clamp((x - X0) / CELL - 0.5, 0, NX - 1.001), j = clamp((y - Y0) / CELL - 0.5, 0, NY - 1.001), k = clamp((z - Z0) / CELL - 0.5, 0, NZ - 1.001), p = i | 0, q = j | 0, r = k | 0, a = i - p, b = j - q, c = k - r, o = p + NX * (q + NY * r)
    return depth[o] + a * (depth[o + 1] - depth[o]) + b * (depth[o + ROW] - depth[o]) + c * (depth[o + SLICE] - depth[o])
  }
  const crowd = new Float32Array(CELLS), torn = new Float32Array(MOST_TORN * 6)
  function crowding() {
    crowd.fill(0)
    for (let c = SLICE + ROW + 1; c < CELLS - SLICE - ROW - 1; c++) {
      if (!count[c]) continue
      let drops = 0, open = 0
      for (let k = -SLICE; k <= SLICE; k += SLICE) for (let j = -ROW; j <= ROW; j += ROW) for (let i = -1; i <= 1; i++) { const o = c + i + j + k; drops += count[o]; open += held[o] === held[c] ? space[o] : 0 }
      crowd[c] = drops / (PER_CELL * open)
    }
  }
  function surface(level) {
    ink.fill(0)
    foam.fill(0)
    first.fill(MX)
    last.fill(-1)
    sink()
    crowding()
    let moving = 0, tears = 0
    for (let p = 0; p < n; p++) {
      const pace = Math.hypot(vx[p], vy[p], vz[p]), c = home[p], full = c < 0 ? 0 : depth[c] > 0 && !held[c] ? 1 : crowd[c]
      if (full < TEARS * smooth(pace, 0.6, 3) + 0.4 * smooth(pace, 2, 4.5)) {
        if (tears < MOST_TORN) torn.set([px[p], py[p], pz[p], vx[p], vy[p], vz[p]], 6 * tears++)
        continue
      }
      if (home[p] < 0 || !deep[home[p]]) splat(px[p], py[p], pz[p], share, white[p])
      if (inside[p] || c >= 0 && !(depth[c] > 0)) white[p] = Math.max(white[p], 0.95 * smooth(pace, 1.3, 3.2))
      moving += Math.min(pace, 2)
    }
    const calm = n ? 1 - smooth(moving / n, 0.3, 1.4) : 0, still = level && calm > 0 ? 0.35 + 0.65 * calm : 0
    for (let k = 0, o = 0; k < MZ; k++) for (let j = 0; j < MY; j++) for (let i = 0; i < MX; i++, o++) if (deeper[cellOfNode[o]]) touch(j + MY * k, i, i)
    widen()
    for (let row = 0; row < ROWS; row++) {
      const from = row * MX, low = end[row] < 0 ? MX : start[row], high = end[row]
      ink.fill(-SURFACE, from, from + low)
      ink.fill(-SURFACE, from + high + 1, from + MX)
      const lift = Y0 + (row % MY) * FINE, out = Z0 + (row / MY | 0) * FINE
      for (let i = low, o = from + low; i <= high; i++, o++) {
        const w = ink[o]
        pale[o] = w > 1e-5 ? foam[o] / w : 0
        let filled = deeper[cellOfNode[o]] ? 1 - SURFACE : w / volumeOf[o] - SURFACE
        if (still) {
          const d = level[3] - (level[0] * (X0 + i * FINE) + level[1] * lift + level[2] * out), away = Math.abs(d)
          if (away < 0.20) {
            const near = 1 - smooth(away, 0.10, 0.20), flat = clamp(d / 0.09, -SURFACE, 1 - SURFACE), off = filled - flat
            filled = filled * (1 - near) + near * (flat + Math.sign(off) * Math.max(Math.abs(off) - 0.42 * still, 0))
          }
        }
        ink[o] = filled
      }
    }
    for (const step of [1, MROW, MSLICE]) {
      rough.set(ink)
      for (let row = MY; row < ROWS - MY; row++) for (let o = row * MX + start[row], to = row * MX + end[row]; o <= to; o++) {
        const here = rough[o], before = rough[o - step], after = rough[o + step]
        if (here > -SURFACE || before > -SURFACE || after > -SURFACE) ink[o] = 0.5 * here + 0.25 * (before + after)
      }
    }
    let corners = 0, faces = 0
    for (let k = 0; k < MZ - 1; k++) for (let j = 0; j < MY - 1; j++) for (let row = j + MY * k, i = start[row], to = Math.min(end[row], MX - 2); i <= to; i++) {
      const o = i + MX * row
      const mask = (ink[o] > 0 ? 1 : 0) | (ink[o + 1] > 0 ? 2 : 0) | (ink[o + MROW] > 0 ? 4 : 0) | (ink[o + MROW + 1] > 0 ? 8 : 0) | (ink[o + MSLICE] > 0 ? 16 : 0) | (ink[o + MSLICE + 1] > 0 ? 32 : 0) | (ink[o + MSLICE + MROW] > 0 ? 64 : 0) | (ink[o + MSLICE + MROW + 1] > 0 ? 128 : 0)
      vertexAt[o] = -1
      if (mask === 0 || mask === 255 || corners === MOST_CORNERS) continue
      let x = 0, y = 0, z = 0, m = 0
      for (let e = 0; e < 24; e += 2) {
        const a = EDGES[e], b = EDGES[e + 1]
        if ((mask >> a & 1) === (mask >> b & 1)) continue
        const p = ink[o + CORNERS[a]], q = ink[o + CORNERS[b]], t = p / (p - q)
        x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t
        m++
      }
      x /= m; y /= m; z /= m
      const s = corners * 3
      spot[s] = X0 + (i + x) * FINE; spot[s + 1] = Y0 + (j + y) * FINE; spot[s + 2] = Z0 + (k + z) * FINE
      let gx = 0, gy = 0, gz = 0, f = 0
      const roomy = i > 0 && j > 0 && k > 0 && i < MX - 2 && j < MY - 2 && k < MZ - 2
      for (let e = 0; e < 8; e++) {
        const q = o + CORNERS[e], X = e & 1, Y = e >> 1 & 1, Z = e >> 2, w = (X ? x : 1 - x) * (Y ? y : 1 - y) * (Z ? z : 1 - z)
        f += w * pale[q]
        if (!roomy) { gy -= w; continue }
        gx += w * (ink[q + 1] - ink[q - 1]); gy += w * (ink[q + MROW] - ink[q - MROW]); gz += w * (ink[q + MSLICE] - ink[q - MSLICE])
      }
      const size = -1 / (Math.hypot(gx, gy, gz) || 1)
      facing[s] = gx * size; facing[s + 1] = gy * size; facing[s + 2] = gz * size
      body[s] = f; body[s + 1] = thickness(spot[s], spot[s + 1], spot[s + 2], facing[s], facing[s + 1], facing[s + 2]); body[s + 2] = sunkAt(spot[s], spot[s + 1], spot[s + 2])
      vertexAt[o] = corners++
    }
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0 || faces + 6 > triangles.length) return
      if (flip) { triangles[faces++] = a; triangles[faces++] = c; triangles[faces++] = b; triangles[faces++] = b; triangles[faces++] = c; triangles[faces++] = d }
      else { triangles[faces++] = a; triangles[faces++] = b; triangles[faces++] = c; triangles[faces++] = b; triangles[faces++] = d; triangles[faces++] = c }
    }
    for (let k = 1; k < MZ - 1; k++) for (let j = 1; j < MY - 1; j++) for (let row = j + MY * k, i = Math.max(start[row], 1), to = Math.min(end[row], MX - 2); i <= to; i++) {
      const o = i + MX * row, full = ink[o] > 0
      if (full !== ink[o + 1] > 0) quad(vertexAt[o - MROW - MSLICE], vertexAt[o - MSLICE], vertexAt[o - MROW], vertexAt[o], !full)
      if (full !== ink[o + MROW] > 0) quad(vertexAt[o - 1 - MSLICE], vertexAt[o - 1], vertexAt[o - MSLICE], vertexAt[o], !full)
      if (full !== ink[o + MSLICE] > 0) quad(vertexAt[o - 1 - MROW], vertexAt[o - MROW], vertexAt[o - 1], vertexAt[o], !full)
    }
    return { spot: spot.slice(0, corners * 3), facing: facing.slice(0, corners * 3), body: body.slice(0, corners * 3), triangles: triangles.slice(0, faces), torn: torn.slice(0, tears * 6) }
  }

  return {
    capacity, room,
    get count() { return n },
    empty() { n = 0; pocket = trapped = 0; pressure.fill(0) },
    fill(litres, level) {
      const wanted = litres / 1000 / DROP
      const spots = []
      for (let c = 0; c < CELLS; c++) if (held[c]) { const [x, y, z] = centre(c); spots.push([level[0] * x + level[1] * y + level[2] * z, c]) }
      spots.sort((a, b) => a[0] - b[0])
      for (const [, c] of spots) {
        const [x, y, z] = centre(c)
        for (let m = 0; m < PER_CELL * space[c]; m++) {
          if (n >= wanted) return
          const a = x + (random() - 0.5) * CELL, b = y + (random() - 0.5) * CELL, d = z + (random() - 0.5) * CELL
          if (within(a, b, d)) add(a, b, d, 0, 0, 0, 0.1)
        }
      }
    },
    step(dt, env) {
      const report = { fell: [], env }
      sound(env)
      let fastest = 0
      for (let p = 0; p < n; p++) fastest = Math.max(fastest, Math.abs(vx[p]), Math.abs(vy[p]), Math.abs(vz[p]))
      const parts = Math.max(Math.ceil(dt / LONGEST_STEP), Math.min(Math.ceil(fastest * dt / (1.4 * CELL)), 2)), h = dt / parts
      for (let part = 0; part < parts; part++) {
        trade(h, env)
        openGates(h, env)
        move(h, env, report)
        sort(env)
        gather(u, mu, vx, 0, 0.5, 0.5)
        gather(v, mv, vy, 0.5, 0, 0.5)
        gather(w, mw, vz, 0.5, 0.5, 0)
        uWas.set(u); vWas.set(v); wWas.set(w)
        breathe(env)
        solve(h, env)
        spread(u, mu); spread(v, mv); spread(w, mw)
        scatter(u, uWas, mu, vx, 0, 0.5, 0.5)
        scatter(v, vWas, mv, vy, 0.5, 0, 0.5)
        scatter(w, wWas, mw, vz, 0.5, 0.5, 0)
        stir(h, env)
      }
      load.fill(0)
      for (let p = 0; p < n; p++) if (inside[p] && home[p] >= 0 && station[home[p]] >= 0) load[station[home[p]]] += DROP
      let energy = 0, m = 0
      for (let p = 0; p < n; p += 3) if (inside[p]) { energy += vx[p] ** 2 + vy[p] ** 2 + vz[p] ** 2; m++ }
      return { load: load.slice(), volume: volume(), stir: m ? Math.sqrt(energy / m) : 0, fell: report.fell, pocket }
    },
    settled([a, b, c], volume) {
      const pull = Math.hypot(a, b, c), up = [-a / pull, -b / pull, -c / pull]
      if (volume < 5 * DROP || up[1] < 0.3) return null
      let low = -2, high = 2
      for (let pass = 0; pass < 14; pass++) {
        const middle = (low + high) / 2
        let filled = 0
        for (let c = 0; c < CELLS; c++) if (held[c]) {
          const y = up[0] * CENTRE[c * 3] + up[1] * CENTRE[c * 3 + 1] + up[2] * CENTRE[c * 3 + 2]
          filled += space[c] * clamp((middle - y) / CELL + 0.5, 0, 1)
        }
        if (filled * CELL ** 3 < volume) low = middle; else high = middle
      }
      return [...up, (low + high) / 2]
    },
    surface,
    points: () => [px, py, pz, inside, n],
  }
}

export function answerWith(shape) {
  const tank = createTank(shape)
  return order => {
    if (order.empty) tank.empty()
    const answer = tank.step(order.dt, order)
    return { ...answer, surface: tank.surface(tank.settled(order.gravity, answer.volume)) }
  }
}
