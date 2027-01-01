import * as THREE from 'three'

const { clamp, smoothstep } = THREE.MathUtils, G = 9.81, WATER = 1025
const STATIONS = 26, AROUND = 14, ROWS = 6, STEP = 1 / 120, ROUNDS = 8, GRIPS = 0.5, READ_AT_MOST = 400000

/** the places that stand out furthest all round her at each of many stations along her, in the frame of `group` */
function outlineOf(model, group, { from, to, above, below, aside }) {
  const into = group.matrixWorld.clone().invert(), whole = new THREE.Matrix4(), p = new THREE.Vector3(), ways = Array.from({ length: AROUND }, (_, k) => [Math.cos(2 * Math.PI * (k + 0.5) / AROUND), Math.sin(2 * Math.PI * (k + 0.5) / AROUND)])
  const found = Array.from({ length: STATIONS }, () => ways.map(() => ({ far: -Infinity, at: null }))), parts = []
  let many = 0
  model.traverseVisible(part => {
    const position = part.isMesh && !part.isInstancedMesh && part.material.visible !== false && !part.material.transparent && part.geometry.attributes.position
    if (!position?.array) return
    parts.push([part, position])
    many += position.count
  })
  const stride = Math.max(Math.round(many / READ_AT_MOST), 1)
  for (const [part, position] of parts) {
    whole.multiplyMatrices(into, part.matrixWorld)
    for (let i = 0; i < position.count; i += stride) {
      p.fromBufferAttribute(position, i).applyMatrix4(whole)
      if (p.y > above || p.y < below || Math.abs(p.z) > aside) continue
      const row = found[Math.floor((p.x - from) / (to - from) * STATIONS)]
      row?.forEach((one, k) => {
        const far = ways[k][0] * p.z + ways[k][1] * p.y
        if (far > one.far) { one.far = far; one.at = p.clone() }
      })
    }
  }
  return found.map(row => row.map(({ at }) => at)).filter(row => row.every(Boolean))
}

/** small boxes that fill her hull, each of which floats */
function cellsOf(hull, { body, length, draught, wide, apart }, stern) {
  const { half, columns, rows, bottom, top } = hull, solid = half.some(v => v > 0), low = solid ? bottom : -draught, step = length / STATIONS, rise = (top - low) / ROWS, cells = []
  for (let i = 0; i < STATIONS; i++) for (let j = 0; j < ROWS; j++) {
    const share = (i + 0.5) / STATIONS, up = (j + 0.5) / ROWS, out = solid ? half[Math.round(up * (rows - 1)) * columns + Math.round(share * (columns - 1))] : body?.[0] ?? wide
    if (out > 0.01) for (const side of [-1, 1]) cells.push({ at: new THREE.Vector3(stern + share * length, low + up * (top - low), side * (apart + (apart ? 0 : out / 2))), volume: step * rise * out, high: rise, side: step * rise })
  }
  return cells
}

/** How low her plates reach over every cell of the land beneath her: `lowest` is a grid of `across` cells to a row whose first stands at `i0`, `j0`, with Infinity where she is not. */
export function footprint({ rings, at, turn }, cell) {
  const many = rings[0].length, places = new Float64Array(rings.length * many * 3)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  rings.forEach((ring, s) => ring.forEach((p, k) => {
    r.copy(p).applyQuaternion(turn).add(at)
    places.set([r.x / cell, r.y, r.z / cell], 3 * (s * many + k))
    x0 = Math.min(x0, r.x / cell); x1 = Math.max(x1, r.x / cell); z0 = Math.min(z0, r.z / cell); z1 = Math.max(z1, r.z / cell)
  }))
  const i0 = Math.floor(x0), j0 = Math.floor(z0), across = Math.floor(x1) - i0 + 1, down = Math.floor(z1) - j0 + 1, lowest = new Float32Array(across * down).fill(Infinity)
  for (let s = 0; s + 1 < rings.length; s++) for (let k = 0; k < many; k++) {
    const p = 3 * (s * many + k), q = 3 * (s * many + (k + 1) % many), u = p + 3 * many, v = q + 3 * many, wide = (a, b, c, d) => Math.ceil(1.15 * Math.max(Math.hypot(places[b] - places[a], places[b + 2] - places[a + 2]), Math.hypot(places[d] - places[c], places[d + 2] - places[c + 2]))) + 1
    const m = wide(p, q, u, v), n = wide(p, u, q, v)
    for (let j = 0; j <= n; j++) {
      const g = j / n, ax = places[p] + (places[u] - places[p]) * g, ay = places[p + 1] + (places[u + 1] - places[p + 1]) * g, az = places[p + 2] + (places[u + 2] - places[p + 2]) * g
      const dx = (places[q] + (places[v] - places[q]) * g - ax) / m, dy = (places[q + 1] + (places[v + 1] - places[q + 1]) * g - ay) / m, dz = (places[q + 2] + (places[v + 2] - places[q + 2]) * g - az) / m
      for (let i = 0; i <= m; i++) {
        const o = (Math.floor(az + i * dz) - j0) * across + Math.floor(ax + i * dx) - i0, y = ay + i * dy
        if (y < lowest[o]) lowest[o] = y
      }
    }
  }
  return { i0, j0, across, down, lowest, over: (x, z) => { const i = Math.floor(x / cell) - i0, j = Math.floor(z / cell) - j0; return i >= 0 && j >= 0 && i < across && j < down ? lowest[j * across + i] : Infinity } }
}

const r = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), inner = new THREE.Vector3(), back = new THREE.Quaternion(), spin = new THREE.Quaternion(), flow = new THREE.Vector2(), LENGTHWAYS = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0)

/**
 * A boat where there is no room for her: her own weight and outline, let fall on the land.
 * `land` tells of a place on it: `solid(x, z)`, what nothing gets through; `surface(x, z)`, the water; `flow(x, z, out)`; `soft`, how far the ground gives way under one side of her, as a share of her breadth;
 * and, where buildings stand, `brittle(x, z)`, how high they still do, which hold up `bears` pascals before they are crushed.
 */
export function createMisfit({ hull, shape, model, group, land, x, z, heading, leans }) {
  model.updateMatrixWorld(true)
  const { length, hullWide, draught, lead } = shape, stern = shape.stern - lead, tall = hull.top + Math.max(0.8 * hullWide, 1.2)
  const rings = outlineOf(model, group, { from: stern - 0.06 * length, to: stern + 1.06 * length, above: tall, below: -1.3 * draught - 1, aside: 1.6 * hullWide + 2 }), points = rings.flat().filter((p, i, all) => !all.slice(Math.max(i - 2, 0), i).some(q => q.distanceTo(p) < 0.02)), cells = cellsOf(hull, shape, stern)
  const sunk = cells.reduce((sum, { at, volume, high }) => sum + volume * clamp(0.5 - at.y / high, 0, 1), 0), wide = Math.max(...points.map(p => Math.abs(p.z))), high = tall + draught
  const middle = cells.reduce((sum, { at, volume, high }) => sum + at.x * volume * clamp(0.5 - at.y / high, 0, 1), 0) / sunk, heart = new THREE.Vector3(middle, Math.min(-draught + 0.52 * (hull.top + draught), 0.35 * hullWide), 0)
  const eases = new THREE.Vector3(12 / (1.3 * (4 * hullWide ** 2 + high ** 2)), 12 / (length ** 2 + 4 * hullWide ** 2), 12 / (length ** 2 + high ** 2))
  const at = new THREE.Vector3(), turn = new THREE.Quaternion().setFromAxisAngle(UP, heading), going = new THREE.Vector3(), turning = new THREE.Vector3(), under = (length * 2 * hullWide) / (rings.length * AROUND / 3.5), QUICKEST = 0.35 * Math.sqrt(length) + 0.6
  const met = points.map(() => ({ n: new THREE.Vector3(), r: new THREE.Vector3(), push: 0, k: 1, bias: 0, on: false }))
  let given = 0, still = 0, hardest = 0, spare = 0, aged = 0

  for (const p of points) p.sub(heart)
  for (const cell of cells) cell.at.sub(heart)
  at.set(x, 0, z)
  {
    const c = Math.cos(heading), s = Math.sin(heading), from = heart.x
    at.x += from * c
    at.z -= from * s
    let lowest = heart.y + land.surface(at.x, at.z)
    for (const p of points) {
      r.copy(p).applyQuaternion(turn)
      lowest = Math.max(lowest, Math.max(land.solid(at.x + r.x, at.z + r.z), land.brittle?.(at.x + r.x, at.z + r.z) ?? -Infinity) - r.y + 0.4)
    }
    at.y = lowest
  }
  turn.multiply(spin.setFromAxisAngle(LENGTHWAYS, 0.035 * leans))

  /** how quickly a push along `n` at `arm` from her middle moves that place */
  const yields = (arm, n) => {
    inner.crossVectors(arm, n).applyQuaternion(back).multiply(eases).applyQuaternion(turn)
    return n.lengthSq() + n.dot(inner.cross(arm))
  }
  const shove = (arm, n, much) => {
    going.addScaledVector(n, much)
    turning.add(inner.crossVectors(arm, n).applyQuaternion(back).multiply(eases).applyQuaternion(turn).multiplyScalar(much))
  }

  function floats(h, thrust) {
    for (const { at: p, volume, high: tall_, side } of cells) {
      r.copy(p).applyQuaternion(turn)
      const px = at.x + r.x, pz = at.z + r.z, wet = clamp(0.5 + (land.surface(px, pz) - at.y - r.y) / tall_, 0, 1)
      if (!wet) continue
      shove(r, UP, G * h * wet * volume / sunk)
      a.copy(turning).cross(r).add(going)
      land.flow(px, pz, flow)
      a.x -= flow.x
      a.z -= flow.y
      const pace = a.length()
      shove(r, a, -Math.min(h * wet * (0.55 * pace + 0.25) * side / sunk, 0.2 / cells.length))
    }
    if (thrust) {
      r.set(stern, -0.5 * draught, 0).sub(heart).applyQuaternion(turn)
      if (land.surface(at.x + r.x, at.z + r.z) > at.y + r.y) going.addScaledVector(a.set(1, 0, 0).applyQuaternion(turn), 0.5 * thrust * h)
    }
  }

  function touches(h) {
    let many = 0
    points.forEach((p, i) => {
      const one = met[i]
      r.copy(p).applyQuaternion(turn)
      const px = at.x + r.x, py = at.y + r.y, pz = at.z + r.z, local = given * clamp(0.5 + p.z * leans / (2 * wide), 0, 1), ground = land.solid(px, pz) - local
      one.push = 0
      one.on = ground > py - 0.02
      const stands = land.brittle?.(px, pz) ?? -Infinity
      if (stands > py && stands > ground) {
        a.copy(turning).cross(r).add(going)
        const rate = Math.hypot(a.x, a.y, a.z)
        if (rate > 1e-3) {
          const most = land.bears * under / (WATER * sunk) * h
          if (a.y < 0) shove(r, UP, Math.min(most, -a.y / yields(r, UP)))
          shove(r, b.set(a.x, 0, a.z), -Math.min(0.5 * most / rate, 0.1))
        }
      }
      if (!one.on) return
      many++
      const e = 0.5, sx = (land.solid(px + e, pz) - land.solid(px - e, pz)) / (2 * e), sz = (land.solid(px, pz + e) - land.solid(px, pz - e)) / (2 * e)
      one.n.set(-sx, 1, -sz).normalize()
      one.r.copy(r)
      one.k = yields(one.r, one.n)
      one.bias = clamp(0.12 * ((ground - py) * one.n.y - 0.03) / h, 0, QUICKEST)
      a.copy(turning).cross(r).add(going)
      hardest = Math.max(hardest, -a.dot(one.n))
    })
    for (let round = 0; many && round < ROUNDS; round++) for (const one of met) {
      if (!one.on) continue
      a.copy(turning).cross(one.r).add(going)
      const had = one.push
      one.push = Math.max(had + (one.bias - a.dot(one.n)) / one.k, 0)
      shove(one.r, one.n, one.push - had)
      a.copy(turning).cross(one.r).add(going)
      a.addScaledVector(one.n, -a.dot(one.n))
      const slips = a.length()
      if (slips < 1e-5) continue
      a.divideScalar(slips)
      shove(one.r, a, -Math.min(slips / yields(one.r, a), GRIPS * one.push / 2))
    }
    return many
  }

  return {
    points, rings, heart, at, turn, going, turning, wide, long: length,
    get settled() { return still > 1.5 }, get aged() { return aged },
    /** how far she lies over, in radians */
    get heel() { return Math.acos(clamp(a.copy(UP).applyQuaternion(turn).y, -1, 1)) },
    get heading() { a.set(1, 0, 0).applyQuaternion(turn); return Math.atan2(-a.z, a.x) },
    wake() { still = 0 },
    /** moves her on; what comes back is how fast she struck the hardest thing she met */
    update(dt, thrust = 0) {
      aged += dt
      if (thrust) still = Math.min(still, 1)
      hardest = 0
      if (still > 3 && !thrust) return 0
      for (spare = Math.min(spare + dt, 0.06); spare >= STEP; spare -= STEP) {
        back.copy(turn).invert()
        going.y -= G * STEP
        floats(STEP, thrust)
        const many = touches(STEP)
        if (many && land.soft) given = Math.min(given + STEP * land.soft * 2 * wide / 7 * smoothstep(aged, 0, 3), land.soft * 2 * wide)
        turning.multiplyScalar(1 - 0.10 * STEP)
        at.addScaledVector(going, STEP)
        spin.set(turning.x * STEP / 2, turning.y * STEP / 2, turning.z * STEP / 2, 0).multiply(turn)
        turn.set(turn.x + spin.x, turn.y + spin.y, turn.z + spin.z, turn.w + spin.w).normalize()
      }
      still = going.length() + turning.length() * 0.3 * length < 0.05 + 0.0008 * length ? still + dt : 0
      return hardest
    },
    /** lays `group` where she is, with the scene's own height `zero` and its middle under her */
    pose(zero) {
      r.copy(heart).applyQuaternion(turn)
      const x = at.x - r.x, z = at.z - r.z
      group.position.set(0, at.y - r.y - zero, 0)
      group.quaternion.copy(turn)
      group.updateMatrix()
      group.updateMatrixWorld(true)
      return a.set(x, 0, z)
    },
  }
}
