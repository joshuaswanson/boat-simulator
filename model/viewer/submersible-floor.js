import * as THREE from 'three'
import { LAMPLIGHT_GLSL, SPECKLE_GLSL, lit } from './submersible-lamps.js'
import { measureClearance } from './submersible-clearance.js'
import { createLife } from './submersible-life.js'
import { CRUST_GLSL, ENDING, OF_THE_DEEP, random, solid } from './submersible-matter.js'
import { DEEPEST, SKIDS } from './submersible-plan.js'
import { createTour } from './submersible-tour.js'
import { origin } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const ACROSS = 192, CELLS = 960, CELL = ACROSS / CELLS, PATCH = 80, WIDE = PATCH * CELL, NEAR = 34, SEABED = DEEPEST - SKIDS, SHOWS_WITHIN = 90, ARRIVES_WITHIN = 260
const SEEN_PAST = 0.8, SMOKE_LASTS = 11, PUFFS = 170, SILT = 900
const FIELDS = [
  { x: 30, z: 34, spires: [[0, 0, 7.4, 1.15], [2.1, 1.5, 4.3, 0.8], [-1.6, 2.2, 5.4, 0.85], [0.9, -2.3, 2.7, 0.6]] },
  { x: 112, z: 46, spires: [[0, 0, 5.2, 1.0], [-2.2, -1.1, 6.6, 0.95], [1.9, -1.6, 3.1, 0.7]] },
  { x: 52, z: 134, spires: [[0, 0, 8.6, 1.3], [2.5, 0.4, 4.9, 0.8], [0.4, 2.6, 3.4, 0.65], [-2.4, -0.9, 2.4, 0.55]] },
]
const RELICS = [
  { kind: 'skeleton', x: 74, z: 88, middle: -2.5, turn: 0.7, sunk: 0.05, flat: 7, ahead: 24, solid: [[1.6, 0, 0.55, 0.45], [0.5, 0, 0.85, 0.8], ...[-0.8, -2, -3.2, -4.4].map(x => [x, 0, 0.95, 1.1]), ...[-5.4, -6.3, -7.2].map(x => [x, 0.3, 0.4, 0.5])] },
  { kind: 'wreck', x: 152, z: 122, middle: 5, turn: -0.5, sunk: 0.75, flat: 15, ahead: 30, solid: [...[3, 5, 7, 9, 11].map(x => [x, 0, 3.3, 6.2]), [13, 0, 2.7, 6.6], [14.6, 0, 1.9, 6.8], [16, 0, 1.1, 6.9], [-5.5, 1.85, 1.9, 2.0], [7.6, -6.9, 0.7, 1.9], [8.0, -5.2, 0.6, 3.8]] },
]
const spiresOf = ({ spires }) => spires.map(([u, v, high, girth]) => [u, v, high, girth * 1.2])
const bulkOf = ({ solid, middle, turn }) => solid.map(([u, v, r, high]) => [(u - middle) * Math.cos(turn) + v * Math.sin(turn), v * Math.cos(turn) - (u - middle) * Math.sin(turn), high, r])
const wrap = (v, n) => ((v % n) + n) % n, nearest = v => wrap(v + ACROSS / 2, ACROSS) - ACROSS / 2

function lattice(n, seed) {
  const roll = random(seed), at = Float32Array.from({ length: n * n }, roll)
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), a = i % n, b = (i + 1) % n, c = (j % n) * n, d = ((j + 1) % n) * n
    return (at[c + a] * (1 - p) + at[c + b] * p) * (1 - q) + (at[d + a] * (1 - p) + at[d + b] * p) * q
  }
}

function pillows(n, seed) {
  const roll = random(seed), at = Float32Array.from({ length: n * n * 3 }, roll)
  return (u, v) => {
    const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y)
    let first = 9, second = 9
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const k = (wrap(j + b, n) * n + wrap(i + a, n)) * 3, dx = i + a + 0.15 + 0.7 * at[k] - x, dy = (j + b + 0.15 + 0.7 * at[k + 1] - y) * (0.75 + 0.5 * at[k + 2]), d = Math.sqrt(dx * dx + dy * dy)
      if (d < first) { second = first; first = d } else if (d < second) second = d
    }
    return Math.sqrt(Math.max(1 - first * first * 1.25, 0)) * Math.min((second - first) * 5, 1)
  }
}

function layFloor() {
  const broad = lattice(6, 11), rolling = lattice(16, 23), rough = lattice(55, 5), gritty = lattice(225, 41), lava = pillows(111, 9), where = lattice(13, 77), heights = new Float32Array(CELLS * CELLS)
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const u = i / CELLS, v = j / CELLS, x = i * CELL, z = j * CELL, bare = smoothstep(where(u, v), 0.42, 0.62)
    let near = 0
    for (const field of FIELDS) near = Math.max(near, Math.exp(-(nearest(x - field.x) ** 2 + nearest(z - field.z) ** 2) / 42))
    let level = 0, base = 0
    for (const { x: a, z: b, flat } of RELICS) {
      const share = 1 - smoothstep(Math.hypot(nearest(x - a), nearest(z - b)), flat, flat + 9)
      if (share > level) [level, base] = [share, 1.5 * (broad(a / ACROSS, b / ACROSS) - 0.5)]
    }
    const lie = 1.5 * (broad(u, v) - 0.5) + 0.75 * (rolling(u, v) - 0.5) + 0.26 * (rough(u, v) - 0.5) + 0.07 * (gritty(u, v) - 0.5) + 0.46 * bare * (1 - 0.6 * near) * lava(u, v) + 1.1 * near + 0.35 * near * (rough(u, v) - 0.3)
    heights[j * CELLS + i] = lerp(lie, base + 0.16 * (rough(u, v) - 0.5) + 0.05 * (gritty(u, v) - 0.5), level)
  }
  return heights
}

function createGround(heights, crust) {
  const table = Object.assign(new THREE.DataTexture(heights, CELLS, CELLS, THREE.RedFormat, THREE.FloatType), { needsUpdate: true })
  const side = PATCH + 1, corner = new Float32Array(side * side * 3), index = []
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) corner.set([i, 0, j], (j * side + i) * 3)
  for (let j = 0; j < PATCH; j++) for (let i = 0; i < PATCH; i++) {
    const a = j * side + i
    index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1)
  }
  const geometry = new THREE.InstancedBufferGeometry(), most = 49, patch = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  geometry.setAttribute('position', new THREE.BufferAttribute(corner, 3))
  geometry.setAttribute('patch_', patch)
  geometry.setIndex(index)
  const material = solid(/* glsl */`
    attribute vec4 patch_;
    uniform highp sampler2D uHeights;
    float heightAt(ivec2 at) { return texelFetch(uHeights, ivec2(mod(vec2(at) + 0.5, ${CELLS.toFixed(1)})), 0).r; }
    void main() {
      ivec2 at = ivec2(patch_.zw + position.xz + 0.5);
      float high = heightAt(at), wide = ${(2 * CELL).toFixed(3)};
      vec3 facing = normalize(vec3(heightAt(at - ivec2(1, 0)) - heightAt(at + ivec2(1, 0)), wide, heightAt(at - ivec2(0, 1)) - heightAt(at + ivec2(0, 1))));
      vOwn = vec3((patch_.z + position.x) * ${CELL.toFixed(3)}, high, (patch_.w + position.z) * ${CELL.toFixed(3)});
      place(vec4(patch_.x + position.x * ${CELL.toFixed(3)}, high - ${SEABED.toFixed(3)}, patch_.y + position.z * ${CELL.toFixed(3)}, 1.0), facing);
    }`, /* glsl */`
    uniform sampler2D uCrust;
    float hot(vec2 at) {
      float near_ = 0.0;
      vec2 fields[${FIELDS.length}] = vec2[](${FIELDS.map(({ x, z }) => `vec2(${x.toFixed(1)}, ${z.toFixed(1)})`).join(', ')});
      for (int i = 0; i < ${FIELDS.length}; i++) { vec2 d = mod(at - fields[i] + ${(ACROSS / 2).toFixed(1)}, ${ACROSS.toFixed(1)}) - ${(ACROSS / 2).toFixed(1)}; near_ = max(near_, exp(-dot(d, d) / 46.0)); }
      return near_;
    }
    vec2 buried(vec2 at) {
      vec3 sites[${RELICS.length}] = vec3[](${RELICS.map(({ x, z, flat }) => `vec3(${x.toFixed(1)}, ${z.toFixed(1)}, ${flat.toFixed(1)})`).join(', ')});
      vec2 share = vec2(0.0);
      for (int i = 0; i < ${RELICS.length}; i++) { vec2 d = mod(at - sites[i].xy + ${(ACROSS / 2).toFixed(1)}, ${ACROSS.toFixed(1)}) - ${(ACROSS / 2).toFixed(1)}; share[i] = 1.0 - smoothstep(sites[i].z * 0.35, sites[i].z + 7.0, length(d)); }
      return share;
    }
    void main() {
      vec2 at = vOwn.xz;
      vec3 facing = normalize(vN);
      vec3 broad = texture2D(uCrust, at * 0.31).rgb, close = texture2D(uCrust, at.yx * 1.27 + 0.4).rgb, grains = texture2D(uCrust, at * 5.3 + 0.7).rgb;
      float fine = broad.b * 0.42 + close.b * 0.33 + grains.b * 0.25;
      vec2 slope = (broad.rg - 0.5) * 1.1 + (close.gr - 0.5) * 0.9 + (grains.rg - 0.5) * 0.8;
      float near_ = hot(at), upward = facing.y, settled = smoothstep(0.80, 0.97, upward - 0.30 * (fine - 0.45)) * smoothstep(0.30, 0.62, cloud(at * 0.23) * 0.6 + cloud(at * 0.9 + 3.0) * 0.4 + 0.12);
      vec2 relic = buried(at);
      settled = max(settled, smoothstep(0.0, 0.5, max(relic.x, relic.y)));
      facing = normalize(facing + mat3(uToShip) * vec3(slope.x, 0.0, slope.y) * mix(0.95, 0.42, settled));
      vec3 basalt = mix(vec3(0.030, 0.031, 0.034), vec3(0.085, 0.082, 0.078), fine), mud = mix(vec3(0.20, 0.175, 0.135), vec3(0.31, 0.275, 0.215), fine);
      vec3 rock = mix(basalt, mud, settled * (1.0 - 0.75 * near_));
      float stain = cloud(at * 1.3 + 20.0) * 0.6 + cloud(at * 4.7) * 0.4;
      rock = mix(rock, mix(vec3(0.075, 0.052, 0.038), vec3(0.30, 0.125, 0.030), stain), near_ * smoothstep(0.42, 0.68, stain) * 0.85);
      rock = mix(rock, vec3(0.52, 0.50, 0.42), near_ * smoothstep(0.60, 0.76, cloud(at * 2.1 + 50.0) * 0.55 + fine * 0.45) * 0.7);
      rock = mix(rock, vec3(0.055, 0.050, 0.044), 0.55 * smoothstep(0.10, 1.0, relic.x * (0.72 + 0.5 * cloud(at * 0.35 + 8.0)) + 0.16 * (fine - 0.5)));
      rock = mix(rock, vec3(0.42, 0.41, 0.36), 0.45 * relic.x * smoothstep(0.35, 0.95, cloud(at * 0.8 + 70.0) * 0.55 + fine * 0.6));
      rock = mix(rock, mix(vec3(0.090, 0.042, 0.020), vec3(0.22, 0.095, 0.034), stain), 0.75 * smoothstep(0.42, 0.95, relic.y * 0.8 + 0.7 * (stain - 0.4)));
      vec3 seen = rock * lamplight(vAt, facing, 0.0) * (0.55 + 0.75 * fine);
      gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
      ${ENDING}
    }`, { uHeights: { value: table }, uCrust: { value: crust } })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  return {
    mesh,
    follow(anchor) {
      const u = origin.x - anchor.x, v = origin.y - anchor.y, reach = Math.ceil(NEAR / WIDE)
      let count = 0
      for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
        const a = Math.floor(u / WIDE) + i, b = Math.floor(v / WIDE) + j, x = a * WIDE - u, z = b * WIDE - v
        if (Math.hypot(Math.max(x, -x - WIDE, 0), Math.max(z, -z - WIDE, 0)) > NEAR || count === most) continue
        patch.setXYZW(count++, x, z, wrap(a * PATCH, CELLS), wrap(b * PATCH, CELLS))
      }
      geometry.instanceCount = count
      patch.needsUpdate = true
    },
  }
}

function lumpiness(seed) {
  const roll = random(seed), table = Float32Array.from({ length: 32 ** 3 }, roll), at = (i, j, k) => table[((i & 31) * 32 + (j & 31)) * 32 + (k & 31)], ease = t => t * t * (3 - 2 * t)
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = ease(x - i), g = ease(y - j), h = ease(z - k)
    const row = (b, c) => lerp(at(i, j + b, k + c), at(i + 1, j + b, k + c), f)
    return lerp(lerp(row(0, 0), row(1, 0), g), lerp(row(0, 1), row(1, 1), g), h)
  }
}

function knobbiness(seed) {
  const roll = random(seed), table = Float32Array.from({ length: 16 ** 3 * 4 }, roll)
  return (x, y, z) => {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
    let least = 9
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const at = ((((i + a) & 15) * 16 + ((j + b) & 15)) * 16 + ((k + c) & 15)) * 4, dx = i + a + table[at] - x, dy = j + b + table[at + 1] - y, dz = k + c + table[at + 2] - z
      least = Math.min(least, (dx * dx + dy * dy + dz * dz) / (0.55 + 0.9 * table[at + 3]))
    }
    return Math.sqrt(Math.max(1 - 2.1 * least, 0))
  }
}

function raiseSpires({ spires }, seed) {
  const lumps = lumpiness(seed), knobs = knobbiness(seed + 2), roll = random(seed + 1), positions = [], crusts = [], index = [], mouths = [], walks = []
  function pipe(x, z, foot, high, girth, leanX, leanZ, mouth, rows, sides) {
    const first = positions.length / 3, ledges = Array.from({ length: Math.round(high * 1.3) }, () => ({ at: foot + high * (0.16 + 0.74 * roll()), side: roll() * 2 * Math.PI, out: 0.25 + 0.55 * roll() ** 2 }))
    const bent = t => [x + leanX * t * t + 0.20 * girth * Math.sin(t * 7 + x * 3) + 0.09 * girth * Math.sin(t * 17 + z), z + leanZ * t * t + 0.20 * girth * Math.sin(t * 6 + z * 5 + 2) + 0.09 * girth * Math.sin(t * 15 + x)]
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, y = foot + high * t, [middleX, middleZ] = bent(t)
      const column = girth * (0.80 - 0.26 * t + 1.05 * (1 - smoothstep(t, 0, 0.22)) ** 1.6), taper = lerp(column, mouth * 1.55, smoothstep(t, 0.55, 1) ** 1.2), rugged = Math.min(taper, 0.55)
      for (let i = 0; i < sides; i++) {
        const a = i / sides * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), X = middleX + c * taper, Z = middleZ + s * taper, askew = 0.35 * lumps(X * 2.3, y * 2.3, Z * 2.3 + 40)
        const heaped = knobs(X * 2.4 + askew, y * 3.4 + askew, Z * 2.4), knobbed = knobs(X * 6.1 + 5, y * 8.0 + askew * 2, Z * 6.1), grainy = knobs(X * 15 + 3, y * 17, Z * 15 + 8), runnel = Math.abs(2 * lumps(X * 5.2 + 20, y * 0.55, Z * 5.2) - 1)
        const relief = 0.60 * (heaped - 0.55) + 0.36 * (knobbed - 0.5) * (0.4 + 0.9 * lumps(X * 1.7, y * 1.7 + 9, Z * 1.7)) + 0.15 * (grainy - 0.5) + 0.34 * (runnel - 0.42) * (1 - smoothstep(t, 0.75, 1))
        let r = taper * (0.62 + 0.62 * lumps(X * 1.5 + 9, y * 0.8, Z * 1.5)) + rugged * relief, drop = 0
        for (const ledge of ledges) {
          const below = ledge.at - y, reach = Math.max(Math.cos(a - ledge.side), 0) ** 0.6 * (0.35 + 1.1 * lumps(X * 4 + ledge.out * 30, 3, Z * 4))
          const lip = ledge.out * rugged * reach * (below < 0 ? Math.exp(-((below / 0.055) ** 2)) : Math.exp(-((below / 0.24) ** 2)))
          r += lip
          drop += 0.35 * lip
        }
        positions.push(middleX + c * r, y - drop - smoothstep(t, 0.80, 1) * 0.16 * lumps(X * 8, 1, Z * 8 + 3), middleZ + s * r)
        crusts.push(clamp(0.52 + 0.80 * relief, 0, 1), high * (1 - t) / Math.max(girth, 0.2))
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) {
      const a = first + j * sides + i, b = first + j * sides + (i + 1) % sides
      index.push(a, a + sides, b, b, a + sides, b + sides)
    }
    walks.push({ first, rows, sides, foot, high })
    const brim = first + rows * sides, throat = positions.length / 3, [topX, topZ] = bent(1)
    const deep = Math.min(0.75, high * 0.22), falls = 5
    for (let j = 1; j <= falls; j++) {
      const down = deep * j / falls, [a, c] = bent(1 - down / high)
      for (let i = 0; i < sides; i++) {
        const share = lerp(0.62, 0.40, j / falls), edge = (brim + i) * 3
        positions.push(a + (positions[edge] - topX) * share, lerp(positions[edge + 1], foot + high, Math.min(j / 2, 1)) - down, c + (positions[edge + 2] - topZ) * share)
        crusts.push(0, 0)
      }
    }
    for (let j = 0; j < falls; j++) for (let i = 0; i < sides; i++) {
      const a = (j ? throat + (j - 1) * sides : brim), b = throat + j * sides, next = (i + 1) % sides
      index.push(a + i, b + i, a + next, a + next, b + i, b + next)
    }
    mouths.push([topX, foot + high - 0.05, topZ, mouth])
  }
  for (const [x, z, high, girth] of spires) {
    pipe(x, z, -0.9, high + 0.9, girth * 0.62, (roll() - 0.5) * 0.8, (roll() - 0.5) * 0.8, 0.10 + 0.05 * roll(), Math.round(high * 34), 112)
    for (let k = 0; k < 3; k++) {
      const a = roll() * 6.28, out = girth * (0.5 + 0.25 * roll()), tall = high * (0.32 + 0.42 * roll())
      pipe(x + out * Math.cos(a), z + out * Math.sin(a), -0.9, tall + 0.9, girth * 0.34, 0.3 * Math.cos(a), 0.3 * Math.sin(a), 0.06 + 0.05 * roll(), Math.round(tall * 34 + 20), 72)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('crust', new THREE.Float32BufferAttribute(crusts, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, mouths, walks }
}

function solidRock(geometry, walks, x, y, z) {
  const p = geometry.attributes.position, points = []
  for (const { first, rows, sides } of walks) for (let j = 0; j <= rows; j++) {
    const ring = first + j * sides
    let a = 0, c = 0
    for (let i = 0; i < sides; i++) { a += p.getX(ring + i) / sides; c += p.getZ(ring + i) / sides }
    for (let i = 0; i < sides; i++) for (const share of [1, 0.8, 0.6, 0.4, 0.2]) points.push(x + a + (p.getX(ring + i) - a) * share, y + p.getY(ring + i), z + c + (p.getZ(ring + i) - c) * share)
  }
  return points
}

const createRock = crust => solid(/* glsl */`
  attribute vec2 crust;
  varying vec2 vCrust;
  void main() {
    vOwn = position;
    vCrust = crust;
    place(modelMatrix * vec4(position, 1.0), normal);
  }`, /* glsl */`
  ${CRUST_GLSL}
  varying vec2 vCrust;
  void main() {
    vec3 p = vOwn, plain = normalize(vN * mat3(uToShip)), share = pow(abs(plain), vec3(4.0));
    share /= share.x + share.y + share.z;
    vec4 broad = wrapped(p * vec3(0.85, 0.62, 0.85), share), close = wrapped(p.zyx * 3.1 + 0.2, share.zyx);
    close.xyz = close.zyx;
    float fine = broad.w * 0.58 + close.w * 0.42, hollow = smoothstep(0.08, 0.66, vCrust.x) * smoothstep(0.05, 0.50, fine), raised = vCrust.x * 0.5 + fine * 0.5;
    vec3 facing = normalize(mat3(uToShip) * normalize(plain + broad.xyz * 0.95 + close.xyz * 0.60));
    float streak = lump(p * vec3(3.4, 0.55, 3.4) + 11.0), region = lump(p * vec3(0.9, 0.55, 0.9) + 31.0), tip = 1.0 - smoothstep(0.3, 3.4, vCrust.y + 1.6 * (region - 0.5));
    vec3 sulfide = mix(vec3(0.024, 0.023, 0.024), vec3(0.074, 0.069, 0.065), smoothstep(0.15, 0.9, fine));
    float rust = smoothstep(0.50, 0.72, region * 0.62 + streak * 0.42 + (fine - 0.5) * 0.20) * (1.0 - tip);
    vec3 ochre = mix(vec3(0.050, 0.028, 0.016), mix(vec3(0.128, 0.046, 0.016), vec3(0.108, 0.068, 0.030), streak), smoothstep(0.15, 0.9, fine));
    vec3 rock = mix(sulfide, ochre, 0.80 * rust);
    float white = smoothstep(0.60, 0.86, raised * 0.9 + 0.22 * tip + 0.42 * (lump(p * vec3(1.9, 1.2, 1.9) + 50.0) - 0.55) + 0.10 * plain.y - 0.05);
    rock = mix(rock, mix(vec3(0.17, 0.165, 0.150), vec3(0.36, 0.352, 0.325), smoothstep(0.35, 0.85, fine)), 0.75 * white);
    rock *= mix(0.22, 1.0, smoothstep(0.02, 0.32, vCrust.y + 0.16 * fine));
    vec3 seen = rock * lamplight(vAt, facing, 0.0) * mix(0.16, 1.30, hollow);
    gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
    ${ENDING}
  }`, { uCrust: { value: crust } })

function createSmoke(mouths, clock) {
  const count = mouths.length * PUFFS, from = new Float32Array(count * 3), nature = new Float32Array(count * 4)
  mouths.forEach(([x, y, z, wide], m) => {
    for (let k = 0; k < PUFFS; k++) {
      from.set([x, y, z], (m * PUFFS + k) * 3)
      nature.set([(k + Math.random()) / PUFFS, Math.random(), Math.random(), wide], (m * PUFFS + k) * 4)
    }
  })
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(from, 3))
  geometry.setAttribute('nature', new THREE.BufferAttribute(nature, 4))
  const material = new THREE.ShaderMaterial({
    uniforms: { ...lit, ...clock }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 nature;
      uniform mat4 uToShip;
      uniform float uTime, uHigh;
      varying vec3 vLit;
      varying float vAge, vFar;
      varying vec2 vSeed;
      ${LAMPLIGHT_GLSL}
      void main() {
        float age = fract(uTime / ${SMOKE_LASTS.toFixed(1)} + nature.x), t = age * ${SMOKE_LASTS.toFixed(1)};
        float up = 2.1 * (1.0 - exp(-0.9 * t)) + 0.62 * t, wide = nature.w * 0.8 + 0.155 * up, a = nature.y * 6.2832, own = position.x * 5.0 + position.z * 3.0;
        vec3 at = position + vec3(cos(a), 0.0, sin(a)) * wide * 0.75 * sqrt(nature.z);
        at.y += up;
        at.x += 0.022 * up * up + 0.16 * wide * sin(uTime * 0.9 - up * 1.7 + own) + 0.09 * up * sin(uTime * 0.23 + own);
        at.z += 0.012 * up * up + 0.16 * wide * cos(uTime * 1.1 - up * 1.5 + own * 2.0);
        vec4 world = modelMatrix * vec4(at, 1.0), seen = viewMatrix * world;
        vFar = fromHelm((uToShip * world).xyz);
        vLit = lamplight((uToShip * world).xyz, vec3(0.0, 1.0, 0.0), 1.0);
        vAge = age;
        vSeed = nature.yz;
        gl_Position = projectionMatrix * seen;
        gl_PointSize = min((nature.w * 1.5 + 0.38 * wide + 0.10) * 2.0 * projectionMatrix[1][1] * uHigh * 0.5 / max(-seen.z, 0.3), 460.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vLit;
      varying float vAge, vFar;
      varying vec2 vSeed;
      ${SPECKLE_GLSL}
      ${OF_THE_DEEP}
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p) * 2.0, c = cos(vSeed.x * 6.2832 + vAge * 3.0), s = sin(vSeed.x * 6.2832 + vAge * 3.0);
        vec2 q = mat2(c, s, -s, c) * p + vSeed * 40.0;
        float billow = cloud(q * 4.5) * 0.55 + cloud(q * 11.0) * 0.30 + cloud(q * 27.0) * 0.15, body = smoothstep(0.30, 0.75, billow + 0.42 * (1.0 - r) - 0.12);
        float left = body * (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(0.0, 0.015, vAge) * pow(1.0 - vAge, 1.5) * 0.78 * smoothstep(0.4, 1.6, 1.0 / gl_FragCoord.w);
        if (left < 0.004) discard;
        gl_FragColor = vec4(seenThrough_(vLit * mix(vec3(0.020, 0.019, 0.019), vec3(0.125, 0.118, 0.112), billow * (1.1 - gl_PointCoord.y * 0.8)), vFar), left);
        ${ENDING}
      }`,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  points.renderOrder = 2.5
  return points
}

function wormShape() {
  const positions = [], plume = [], index = [], sides = 12, rings = [...Array.from({ length: 10 }, (_, k) => [0.086 * k, 0.013 + 0.0006 * k, 0]), [0.80, 0.0195, 0], [0.80, 0.008, 1], [0.825, 0.012, 1], [0.86, 0.021, 1], [0.90, 0.026, 1], [0.94, 0.024, 1], [0.975, 0.016, 1], [1.0, 0.003, 1]]
  for (const [y, r, red] of rings) for (let i = 0; i < sides; i++) {
    const a = i / sides * 2 * Math.PI
    const lobed = red ? 1 + 0.45 * Math.cos(3 * a + 9 * y) : 1
    positions.push(r * lobed * Math.cos(a), y - (red ? 0.02 * Math.cos(3 * a + 9 * y) * (y - 0.8) * 5 : 0), r * lobed * Math.sin(a) * (red ? 0.7 : 1))
    plume.push(red)
  }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < sides; i++) {
    const a = j * sides + i, b = j * sides + (i + 1) % sides
    index.push(a, a + sides, b, b, a + sides, b + sides)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('plume', new THREE.Float32BufferAttribute(plume, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

const createWormSkin = clock => solid(/* glsl */`
  attribute float plume;
  uniform float uTime;
  varying float vPlume, vUp;
  void main() {
    vec3 root = instanceMatrix[3].xyz;
    vec4 at = instanceMatrix * vec4(position * cowering((uToShip * modelMatrix * vec4(root, 1.0)).xyz), 1.0);
    float bend = position.y * position.y, own = fract(sin(root.x * 91.7 + root.z * 47.3) * 4375.8), tall = length(instanceMatrix[1].xyz), curl = 6.2832 * fract(own * 17.0);
    at.xz += vec2(cos(curl), sin(curl)) * tall * (0.30 * own * bend + 0.05 * sin(position.y * 7.0 + own * 20.0) * position.y);
    at.x += 0.07 * bend * sin(uTime * 0.8 + root.x * 4.0 + root.z * 2.0);
    at.z += 0.05 * bend * cos(uTime * 0.67 + root.z * 5.0);
    vPlume = plume;
    vUp = position.y;
    vOwn = vec3(atan(position.z, position.x), position.y * length(instanceMatrix[1].xyz), root.x * 7.0 + root.z * 13.0);
    place(modelMatrix * at, normalize(mat3(instanceMatrix) * normal));
  }`, /* glsl */`
  varying float vPlume, vUp;
  void main() {
    float own = fract(sin(vOwn.z) * 43758.5), ringed = 0.95 + 0.05 * sin(vOwn.y * 90.0 + 8.0 * cloud(vec2(vOwn.y * 9.0, own * 30.0))), combed = 0.62 + 0.38 * cloud(vec2(vOwn.x * 9.0 + own * 40.0, vOwn.y * 22.0));
    vec3 tube = mix(vec3(0.50, 0.475, 0.40), vec3(0.17, 0.14, 0.095), clamp(smoothstep(0.75, 0.0, vUp) * 0.7 + 0.5 * cloud(vec2(vOwn.y * 14.0, own * 50.0)) * own, 0.0, 1.0)) * ringed, red = mix(vec3(0.34, 0.012, 0.010), vec3(0.56, 0.040, 0.026), own) * combed;
    vec3 seen = mix(tube, red, vPlume) * lamplight(vAt, normalize(vN), 0.35) * (0.35 + 0.65 * smoothstep(0.0, 0.5, vUp));
    gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
    ${ENDING}
  }`, clock)

const createShellSkin = () => solid(/* glsl */`
  void main() {
    vOwn = position + instanceMatrix[3].xyz * 7.0;
    place(modelMatrix * instanceMatrix * vec4(position, 1.0), normalize(mat3(instanceMatrix) * (normal / vec3(1.0, 0.18, 0.36))));
  }`, /* glsl */`
  void main() {
    vec3 seen = mix(vec3(0.62, 0.60, 0.53), vec3(0.30, 0.25, 0.18), 0.65 * lump(vOwn * 1.3)) * lamplight(vAt, normalize(vN), 0.1);
    gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
    ${ENDING}
  }`)

function settleLife({ x, z }, heightAt, seed, skins, clearance) {
  const roll = random(seed), worms = [], shells = [], stems = [], place = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Euler(), ground = (a, b) => heightAt(x + a, z + b)
  const clear = (a, b, high, room) => clearance.at(x + a, ground(a, b) + high, z + b) > room
  for (const [u, v, , girth] of FIELDS.find(field => field.x === x).spires) for (let clump = 0; clump < 3; clump++) {
    const a = roll() * 6.28, out = girth * (1.25 + 0.7 * roll()), cx = u + out * Math.cos(a), cz = v + out * Math.sin(a), tall = 0.55 + 0.75 * roll()
    for (let k = 0; k < 46; k++) {
      const b = roll() * 6.28, r = 0.52 * Math.sqrt(roll()), px = cx + r * Math.cos(b), pz = cz + r * Math.sin(b), high = tall * (1.15 - 0.9 * r) * (0.65 + 0.5 * roll()), thick = 0.75 + 0.5 * roll()
      if (!clear(px, pz, 0.05, 0.16) || !clear(px, pz, high * 0.5, 0.26) || !clear(px, pz, high, 0.34)) continue
      for (let up = 0; up <= high; up += 0.12) stems.push(x + px, ground(px, pz) + up, z + pz)
      worms.push(place.compose(new THREE.Vector3(px, ground(px, pz) - 0.06, pz), turn.setFromEuler(lean.set(0.75 * r * Math.sin(b) + 0.2 * (roll() - 0.5), roll() * 6.28, -0.75 * r * Math.cos(b) + 0.2 * (roll() - 0.5))), new THREE.Vector3(thick, high, thick)).clone())
    }
  }
  for (let bed = 0; bed < 8; bed++) {
    const a = roll() * 6.28, out = 2.5 + 5 * roll(), cx = out * Math.cos(a), cz = out * Math.sin(a)
    for (let k = 0; k < 34; k++) {
      const b = roll() * 6.28, r = 0.95 * roll(), px = cx + r * Math.cos(b), pz = cz + r * Math.sin(b), long = 0.055 + 0.055 * roll()
      if (clear(px, pz, 0.05, 0.18)) shells.push(place.compose(new THREE.Vector3(px, ground(px, pz) + 0.012, pz), turn.setFromEuler(lean.set(roll() * 0.9 - 0.45, roll() * 6.28, roll() * 0.7 - 0.35)), new THREE.Vector3(long, long * 0.42, long * 0.58)).clone())
    }
  }
  const crowd = (geometry, skin, all) => {
    const mesh = new THREE.InstancedMesh(geometry, skin, all.length)
    all.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.frustumCulled = false
    return mesh
  }
  clearance.seed(stems)
  return [crowd(skins.worm, skins.wormSkin, worms), crowd(skins.shell, skins.shellSkin, shells)]
}

function createSilt(clock) {
  const geometry = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(SILT * 3), 3), nature = new THREE.BufferAttribute(new Float32Array(SILT * 4), 4), grains = Array.from({ length: SILT }, () => ({ x: 0, y: -9e3, z: 0, vx: 0, vy: 0, vz: 0, age: 1, lasts: 1, size: 0, seed: Math.random() }))
  geometry.setAttribute('position', at)
  geometry.setAttribute('nature', nature)
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...lit, ...clock }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 nature;
      uniform mat4 uToShip;
      uniform float uHigh;
      varying vec3 vLit, vNature;
      varying float vFar;
      ${LAMPLIGHT_GLSL}
      void main() {
        vec4 seen = viewMatrix * vec4(position, 1.0);
        vFar = fromHelm((uToShip * vec4(position, 1.0)).xyz);
        vLit = lamplight((uToShip * vec4(position, 1.0)).xyz, vec3(0.0, 1.0, 0.0), 1.0);
        vNature = nature.yzw;
        gl_Position = nature.y > 0.0 ? projectionMatrix * seen : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = min(nature.x * 2.0 * projectionMatrix[1][1] * uHigh * 0.5 / max(-seen.z, 0.3), 420.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vLit, vNature;
      varying float vFar;
      ${SPECKLE_GLSL}
      ${OF_THE_DEEP}
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = length(p) * 2.0, billow = cloud(p * 4.0 + vNature.y * 50.0) * 0.6 + cloud(p * 11.0 + vNature.y * 90.0) * 0.4;
        gl_FragColor = vec4(seenThrough_(vLit * vec3(0.34, 0.295, 0.225) * (0.7 + 0.6 * billow), vFar), vNature.x * 0.34 * smoothstep(0.25, 0.75, billow + 0.35 * (1.0 - r)) * (1.0 - smoothstep(0.4, 1.0, r)) * smoothstep(0.4, 1.4, vFar));
        ${ENDING}
      }`,
  }))
  points.frustumCulled = false
  points.renderOrder = 2.4
  let next = 0
  return {
    points,
    puff(x, y, z, vx, vy, vz, size) { Object.assign(grains[next = (next + 1) % SILT], { x, y, z, vx, vy, vz, size, age: 0, lasts: 5 + 8 * Math.random() }) },
    clear() { for (const g of grains) g.age = g.lasts },
    advance(dt, drift) {
      const slowing = Math.exp(-1.1 * dt)
      grains.forEach((g, i) => {
        g.age += dt
        const share = clamp(g.age / g.lasts, 0, 1)
        g.vx *= slowing
        g.vz *= slowing
        g.vy = g.vy * slowing - 0.012 * dt
        g.x += (g.vx - drift.x) * dt
        g.y += g.vy * dt
        g.z += (g.vz - drift.y) * dt
        at.setXYZ(i, g.x, g.y, g.z)
        nature.setXYZW(i, g.size * (1 + 2.6 * Math.sqrt(share)), smoothstep(share, 0, 0.05) * (1 - share) ** 1.4, g.seed, 0)
      })
      at.needsUpdate = nature.needsUpdate = true
    },
  }
}

export function createSeaFloor() {
  const group = new THREE.Group(), clock = { uTime: { value: 0 }, uHigh: { value: 1 } }, anchor = new THREE.Vector2(), silt = createSilt(clock), pushed = new THREE.Vector2()
  const tour = createTour([...FIELDS, ...RELICS], [...FIELDS.map(field => [field, spiresOf(field)]), ...RELICS.map(relic => [relic, bulkOf(relic)])].flatMap(([{ x, z }, bulk]) => bulk.map(([u, v, , r]) => ({ x: x + u, z: z + v, r }))), ACROSS)
  let heights, ground, life, fields = [], relics = [], arrived = false, visits = 0, first = Math.floor(Math.random() * FIELDS.length)
  group.visible = false

  const heightAt = (x, z) => {
    const u = wrap(x / CELL, CELLS), v = wrap(z / CELL, CELLS), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => heights[(b % CELLS) * CELLS + a % CELLS]
    return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g)
  }
  const under = (x, z) => heights ? SEABED - heightAt(x + origin.x - anchor.x, z + origin.y - anchor.y) : SEABED
  const each = visit => {
    for (const { x, z, bulk, spires } of [...fields, ...relics]) for (const [u, v, high, girth] of bulk) visit(nearest(x + u + anchor.x - origin.x), nearest(z + v + anchor.y - origin.y), high, girth, Boolean(spires))
  }

  return {
    group, silt,
    load(crust, models) {
      heights = layFloor()
      ground = createGround(heights, crust)
      const rock = createRock(crust), skins = { worm: wormShape(), wormSkin: createWormSkin(clock), shell: new THREE.SphereGeometry(1, 14, 8), shellSkin: createShellSkin() }
      fields = FIELDS.map((field, i) => {
        const root = heightAt(field.x, field.z), whole = new THREE.Group(), { geometry, mouths, walks } = raiseSpires(field, 31 + 17 * i), spires = new THREE.Mesh(geometry, rock), standing = new THREE.Group()
        spires.frustumCulled = false
        standing.position.y = root
        standing.add(spires, createSmoke(mouths, clock))
        const clearance = measureClearance(solidRock(geometry, walks, field.x, root, field.z))
        whole.add(standing, ...settleLife(field, heightAt, 5 + i, skins, clearance))
        group.add(whole)
        return { ...field, root, whole, geometry, walks, clearance, bulk: spiresOf(field).map(([u, v, high, girth]) => [u, v, high + root, girth]) }
      })
      life = createLife({ models, crust, clock, heightAt, fields, relics: RELICS.map(relic => ({ ...relic, root: heightAt(relic.x, relic.z) })), across: ACROSS })
      relics = RELICS.map((relic, i) => {
        const root = heightAt(relic.x, relic.z), whole = life.relics[i]
        group.add(whole)
        return { ...relic, root, whole, bulk: bulkOf(relic).map(([u, v, high, r]) => [u, v, high + root, r]) }
      })
      group.add(life.group)
      group.add(ground.mesh, silt.points)
    },
    clear() {
      arrived = false
      silt.clear()
    },
    tour,
    get arrived() { return arrived },
    get whereabouts() { return [origin.x - anchor.x, origin.y - anchor.y] },
    levelUnder: (x, z) => -under(x, z),
    nearestSpire() {
      let least = Infinity
      for (const { x, z, spires } of fields) for (const [u, v] of spires) least = Math.min(least, Math.hypot(nearest(x + u + anchor.x - origin.x), nearest(z + v + anchor.y - origin.y)))
      return least
    },
    rise: (x, z) => heights ? heightAt(x + origin.x - anchor.x, z + origin.y - anchor.y) : 0,
    echo(x, z, deep) {
      let loud = 0
      if (group.visible) each((a, b, high, r) => { if (Math.hypot(x - a, z - b) < r + 0.25 && deep - SKIDS > SEABED - high) loud = 0.95 })
      return loud
    },
    shallowestUnder(heading) {
      const c = Math.cos(heading), s = Math.sin(heading)
      let least = Infinity
      for (const x of [-1.8, -0.6, 0.6, 1.8, 2.8]) for (const z of [-0.74, 0.74]) least = Math.min(least, under(x * c + z * s, z * c - x * s))
      return least
    },
    slopeUnder(heading) {
      const c = Math.cos(heading), s = Math.sin(heading)
      return clamp(Math.atan2(under(-1.7 * c, 1.7 * s) - under(2 * c, -2 * s), 3.7) * 0.5, -0.05, 0.05)
    },
    /** whether anything standing on the floor, or the smoke above it, comes between two places */
    hides(from, to) {
      const dx = to.x - from.x, dz = to.z - from.z, far = Math.max(dx * dx + dz * dz, 1e-3)
      let hidden = false
      if (group.visible) each((x, z, high, girth, smokes) => {
        const share = clamp(((x - from.x) * dx + (z - from.z) * dz) / far, 0, 1)
        hidden ||= Math.hypot(from.x + share * dx - x, from.z + share * dz - z) < girth + SEEN_PAST * (smokes ? 2 : 1) && (smokes || lerp(from.y, to.y, share) < high - SEABED + SEEN_PAST)
      })
      return hidden
    },
    ahead(heading, from) {
      const c = Math.cos(heading), s = Math.sin(heading)
      let least = Infinity
      each((x, z, high, r) => {
        const along = x * c - z * s, off = Math.abs(x * s + z * c)
        if (along > 0 && off < r + 1.9) least = Math.min(least, along - r - from)
      })
      return least
    },
    shove(x, z, r, deep) {
      let hit = null
      each((a, b, high, girth) => {
        const dx = x - a, dz = z - b, far = Math.hypot(dx, dz), over = r + girth - far
        if (over <= 0 || deep - SKIDS < SEABED - high) return
        pushed.set(dx, dz).multiplyScalar(over / Math.max(far, 1e-3))
        anchor.sub(pushed)
        hit = pushed
      })
      return hit
    },
    see(high) { clock.uHigh.value = high },
    advance(t, dt, ship, drift) {
      clock.uTime.value = t
      const left = DEEPEST - ship.deep
      if (left > ARRIVES_WITHIN) arrived = false
      else if (!arrived) {
        arrived = true
        const vent = FIELDS[(first + visits) % FIELDS.length], place = visits % 2 ? RELICS[(visits >> 1) % RELICS.length] : { x: vent.x + vent.spires[0][0], z: vent.z + vent.spires[0][1], ahead: 19 }, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
        anchor.set(origin.x + place.ahead * c - place.x, origin.y - place.ahead * s - place.z)
        visits++
      }
      group.visible = left < SHOWS_WITHIN
      if (!group.visible) return
      ground.follow(anchor)
      for (const { x, z, whole, root, sunk } of [...fields, ...relics]) {
        whole.position.set(nearest(x + anchor.x - origin.x), (sunk === undefined ? 0 : root - sunk) - SEABED, nearest(z + anchor.y - origin.y))
        whole.visible = Math.hypot(whole.position.x, whole.position.z) < NEAR + 14
      }
      life.group.position.y = -SEABED
      life.advance(t, dt, anchor.x - origin.x, anchor.y - origin.y, ship)
      silt.advance(dt, drift)
    },
  }
}
