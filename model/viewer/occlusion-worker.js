const LAMP_REACH = 20
let FROM, NX, NY, NZ, COUNT

function fillCells(p, index) {
  const area = new Float32Array(COUNT)
  const cell = (x, y, z) => {
    const i = Math.floor(x - FROM[0]), j = Math.floor(y - FROM[1]), k = Math.floor(z - FROM[2])
    return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k)
  }
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const size = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), n = Math.min(Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)) / 0.6), 160), share = size / (n * n)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let u = (i + 0.5) / n, v = (j + 0.5) / n
      if (u + v > 1) { u = 1 - u; v = 1 - v }
      const at = cell(p[a] + ux * u + vx * v, p[a + 1] + uy * u + vy * v, p[a + 2] + uz * u + vz * v)
      if (at >= 0) area[at] += share
    }
  }
  return area.map(a => 1 - Math.exp(-1.5 * a))
}

function skyVisibility(solid) {
  const mean = new Float32Array(COUNT), towards = [0, 1, 2].map(() => new Float32Array(COUNT)), seen = new Float32Array(COUNT)
  let directions = 0
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    if (!dx && !dy && !dz) continue
    directions++
    const length = Math.hypot(dx, dy, dz), step = dx + NX * (dy + NY * dz), weights = [dx / length, dy / length, dz / length], recover = 0.012 * length
    const order = (n, d) => d > 0 ? [n - 1, -1, -1] : [0, n, 1]
    const [x0, x1, xs] = order(NX, dx), [y0, y1, ys] = order(NY, dy), [z0, z1, zs] = order(NZ, dz)
    for (let z = z0; z !== z1; z += zs) for (let y = y0; y !== y1; y += ys) for (let x = x0; x !== x1; x += xs) {
      const i = x + NX * (y + NY * z), open = x + dx < 0 || x + dx >= NX || y + dy < 0 || y + dy >= NY || z + dz < 0 || z + dz >= NZ
      const clear = open ? 1 : seen[i + step] * (1 - solid[i + step]), v = clear + (1 - clear) * recover
      seen[i] = v
      mean[i] += v
      for (let a = 0; a < 3; a++) if (weights[a]) towards[a][i] += v * weights[a]
    }
  }
  const data = new Uint8Array(COUNT * 4)
  for (let i = 0; i < COUNT; i++) {
    for (let a = 0; a < 3; a++) data[i * 4 + a] = 255 * Math.min(Math.max(towards[a][i] / directions * 1.6 + 0.5, 0), 1)
    data[i * 4 + 3] = 255 * mean[i] / directions
  }
  return data
}

function lampLight(solid, lamps) {
  const field = new Float32Array(COUNT * 4)
  for (const { x, y, z, size } of lamps) {
    const cx = x - FROM[0], cy = y - FROM[1], cz = z - FROM[2], reach = LAMP_REACH * Math.min(size, 1)
    for (let k = Math.max(0, Math.floor(cz - reach)); k < Math.min(NZ, cz + reach); k++) for (let j = Math.max(0, Math.floor(cy - reach)); j < Math.min(NY, cy + reach); j++) for (let i = Math.max(0, Math.floor(cx - reach)); i < Math.min(NX, cx + reach); i++) {
      const dx = cx - i - 0.5, dy = cy - j - 0.5, dz = cz - k - 0.5, d = Math.hypot(dx, dy, dz)
      if (d > reach || d < 0.01) continue
      let through = 1
      for (let s = 1.2; s < d - 1.2 && through > 0.02; s += 1) through *= 1 - solid[Math.floor(i + 0.5 + dx * s / d) + NX * (Math.floor(j + 0.5 + dy * s / d) + NY * Math.floor(k + 0.5 + dz * s / d))]
      const light = 22 * size * through * (1 - (d / reach) ** 2) ** 2 / (d * d + 2.5) * (dy > 0 ? 1 : 0.45), o = 4 * (i + NX * (j + NY * k))
      field[o] += light * dx / d
      field[o + 1] += light * dy / d
      field[o + 2] += light * dz / d
      field[o + 3] += light
    }
  }
  const data = new Uint8Array(COUNT * 4)
  for (let o = 0; o < data.length; o += 4) {
    const total = field[o + 3]
    for (let a = 0; a < 3; a++) data[o + a] = 255 * (total > 1e-4 ? 0.5 + 0.5 * field[o + a] / total : 0.5)
    data[o + 3] = 255 * total / (1 + total)
  }
  return data
}

onmessage = ({ data: { position, index, lamps, from, span } }) => {
  FROM = from
  ;[NX, NY, NZ] = span
  COUNT = NX * NY * NZ
  const solid = fillCells(position, index), open = skyVisibility(solid), lamplight = lampLight(solid, lamps)
  postMessage({ open, lamplight }, [open.buffer, lamplight.buffer])
}
