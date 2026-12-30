import * as THREE from 'three'

const CELL = 0.16, FAR = 99

/** how far every point round some solid things is from the nearest of them; `points` are x, y, z triples */
export function measureClearance(points, room = 1.6) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i])
    high[i % 3] = Math.max(high[i % 3], points[i])
  }
  const from = low.map(v => v - room), [nx, ny, nz] = high.map((v, k) => Math.ceil((v + room - from[k]) / CELL) + 1), far = new Float32Array(nx * ny * nz).fill(FAR)
  const steps = [], lengths = []
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (k * 9 + j * 3 + i < 0) {
    steps.push((k * ny + j) * nx + i)
    lengths.push(Math.hypot(i, j, k) * CELL)
  }

  function seed(more) {
    for (let i = 0; i < more.length; i += 3) {
      const a = Math.round((more[i] - from[0]) / CELL), b = Math.round((more[i + 1] - from[1]) / CELL), c = Math.round((more[i + 2] - from[2]) / CELL)
      if (a >= 0 && b >= 0 && c >= 0 && a < nx && b < ny && c < nz) far[(c * ny + b) * nx + a] = 0
    }
    for (const way of [1, -1]) {
      for (let c = 1; c < nz - 1; c++) for (let b = 1; b < ny - 1; b++) for (let a = 1; a < nx - 1; a++) {
        const n = (c * ny + b) * nx + a, at = way > 0 ? n : far.length - 1 - n
        let least = far[at]
        if (least === 0) continue
        for (let k = 0; k < 13; k++) {
          const through = far[at + steps[k] * way] + lengths[k]
          if (through < least) least = through
        }
        far[at] = least
      }
    }
  }
  seed(points)

  function at(x, y, z) {
    const u = (x - from[0]) / CELL, v = (y - from[1]) / CELL, w = (z - from[2]) / CELL
    if (!(u >= 0 && v >= 0 && w >= 0 && u < nx - 1 && v < ny - 1 && w < nz - 1)) return FAR
    const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w), f = u - i, g = v - j, h = w - k, n = (k * ny + j) * nx + i, mix = THREE.MathUtils.lerp
    const row = m => mix(mix(far[m], far[m + 1], f), mix(far[m + nx], far[m + nx + 1], f), g)
    return mix(row(n), row(n + nx * ny), h)
  }
  return { at, seed }
}

const BLOCK = 0.16, HEADROOM = 0.26

/** tells whether a rock reaches into the room a body needs: an oval `long` by `wide` round `at`, from `belly` upwards */
export function measureRock(geometry) {
  const { array: corner, count } = geometry.attributes.position, index = geometry.index.array, p = new Float32Array(count * 3 + index.length), blocks = new Map()
  p.set(corner)
  for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) p[count * 3 + t + k] = (corner[index[t] * 3 + k] + corner[index[t + 1] * 3 + k] + corner[index[t + 2] * 3 + k]) / 3
  const block = v => Math.floor(v / BLOCK) + 512, key = (a, b, c) => (a * 1024 + b) * 1024 + c
  for (let i = 0; i < p.length; i += 3) {
    const id = key(block(p[i]), block(p[i + 1]), block(p[i + 2]))
    if (blocks.has(id)) blocks.get(id).push(i)
    else blocks.set(id, [i])
  }

  return function crowds(at, forward, up, right, long, wide, belly) {
    const middle = (belly + HEADROOM) / 2, tall = HEADROOM - middle, x = at.x + up.x * middle, y = at.y + up.y * middle, z = at.z + up.z * middle
    const reach = axis => Math.abs(up[axis]) * tall + Math.hypot(forward[axis] * long, right[axis] * wide)
    const rx = reach('x'), ry = reach('y'), rz = reach('z')
    for (let a = block(x - rx); a <= block(x + rx); a++) for (let b = block(y - ry); b <= block(y + ry); b++) for (let c = block(z - rz); c <= block(z + rz); c++) {
      for (const i of blocks.get(key(a, b, c)) ?? []) {
        const u = p[i] - at.x, v = p[i + 1] - at.y, w = p[i + 2] - at.z, high = u * up.x + v * up.y + w * up.z
        if (high < belly || high > HEADROOM) continue
        const f = (u * forward.x + v * forward.y + w * forward.z) / long, r = (u * right.x + v * right.y + w * right.z) / wide
        if (f * f + r * r < 1) return true
      }
    }
    return false
  }
}
