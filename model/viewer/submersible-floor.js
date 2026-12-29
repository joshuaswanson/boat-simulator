import * as THREE from 'three'
import { LAMPLIGHT_GLSL, SPECKLE_GLSL, lit } from './submersible-lamps.js'
import { DEEPEST, SKIDS } from './submersible-plan.js'
import { origin } from './sea.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const ACROSS = 128, CELLS = 640, CELL = ACROSS / CELLS, PATCH = 80, WIDE = PATCH * CELL, NEAR = 34, SEABED = DEEPEST - SKIDS, SHOWS_WITHIN = 90, ARRIVES_WITHIN = 260, VENT_AHEAD = 15
const CLEAR = 0.030, SMOKE_LASTS = 11, PUFFS = 170, SILT = 900
const FIELDS = [
  { x: 30, z: 34, spires: [[0, 0, 7.4, 1.15], [2.1, 1.5, 4.3, 0.8], [-1.6, 2.2, 5.4, 0.85], [0.9, -2.3, 2.7, 0.6]] },
  { x: 92, z: 50, spires: [[0, 0, 5.2, 1.0], [-2.2, -1.1, 6.6, 0.95], [1.9, -1.6, 3.1, 0.7]] },
  { x: 56, z: 100, spires: [[0, 0, 8.6, 1.3], [2.5, 0.4, 4.9, 0.8], [0.4, 2.6, 3.4, 0.65], [-2.4, -0.9, 2.4, 0.55]] },
]
const wrap = (v, n) => ((v % n) + n) % n, nearest = v => wrap(v + ACROSS / 2, ACROSS) - ACROSS / 2

const random = seed => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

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
  const broad = lattice(4, 11), rolling = lattice(11, 23), rough = lattice(37, 5), gritty = lattice(150, 41), lava = pillows(74, 9), where = lattice(9, 77), heights = new Float32Array(CELLS * CELLS)
  for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
    const u = i / CELLS, v = j / CELLS, x = i * CELL, z = j * CELL, bare = smoothstep(where(u, v), 0.42, 0.62)
    let near = 0
    for (const field of FIELDS) near = Math.max(near, Math.exp(-(nearest(x - field.x) ** 2 + nearest(z - field.z) ** 2) / 42))
    heights[j * CELLS + i] = 1.5 * (broad(u, v) - 0.5) + 0.75 * (rolling(u, v) - 0.5) + 0.26 * (rough(u, v) - 0.5) + 0.07 * (gritty(u, v) - 0.5) + 0.46 * bare * (1 - 0.6 * near) * lava(u, v) + 1.1 * near + 0.35 * near * (rough(u, v) - 0.3)
  }
  return heights
}

const OF_THE_DEEP = /* glsl */`
  vec3 seenThrough_(vec3 colour, float far) { return colour * exp(-far * vec3(0.080, 0.026, 0.019)) * exp(-pow(far * ${CLEAR.toFixed(3)}, 2.0)); }`
const ENDING = '#include <tonemapping_fragment>\n#include <colorspace_fragment>'
const varyings = 'varying vec3 vAt, vN, vOwn; varying float vFar;'
const placed = /* glsl */`
  uniform mat4 uToShip;
  ${varyings}
  void place(vec4 world, vec3 facing) {
    vAt = (uToShip * world).xyz;
    vN = mat3(uToShip) * facing;
    vec4 seen = viewMatrix * world;
    vFar = length(seen.xyz);
    gl_Position = projectionMatrix * seen;
  }`
const solid = (vertexShader, fragmentShader, uniforms = {}) => new THREE.ShaderMaterial({ uniforms: { ...lit, ...uniforms }, vertexShader: `${placed}\n${vertexShader}`, fragmentShader: `uniform mat4 uToShip;\n${varyings}\n${SPECKLE_GLSL}\n${LAMPLIGHT_GLSL}\n${OF_THE_DEEP}\n${fragmentShader}` })

function createGround(heights) {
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
    float hot(vec2 at) {
      float near_ = 0.0;
      vec2 fields[${FIELDS.length}] = vec2[](${FIELDS.map(({ x, z }) => `vec2(${x.toFixed(1)}, ${z.toFixed(1)})`).join(', ')});
      for (int i = 0; i < ${FIELDS.length}; i++) { vec2 d = mod(at - fields[i] + ${(ACROSS / 2).toFixed(1)}, ${ACROSS.toFixed(1)}) - ${(ACROSS / 2).toFixed(1)}; near_ = max(near_, exp(-dot(d, d) / 46.0)); }
      return near_;
    }
    float grit(vec2 p) { return cloud(p * 1.7) * 0.40 + cloud(p * 5.3 + 4.0) * 0.27 + cloud(p * 14.0 + 9.0) * 0.20 + cloud(p * 39.0) * 0.13 * (1.0 - smoothstep(3.0, 9.0, vFar)); }
    void main() {
      vec2 at = vOwn.xz;
      vec3 facing = normalize(vN);
      float fine = grit(at), step_ = 0.012 + 0.0025 * vFar;
      vec2 slope = vec2(grit(at + vec2(step_, 0.0)) - fine, grit(at + vec2(0.0, step_)) - fine) / step_;
      float near_ = hot(at), upward = facing.y, settled = smoothstep(0.80, 0.97, upward - 0.30 * (fine - 0.45)) * smoothstep(0.30, 0.62, cloud(at * 0.23) * 0.6 + cloud(at * 0.9 + 3.0) * 0.4 + 0.12);
      facing = normalize(facing - mat3(uToShip) * vec3(slope.x, 0.0, slope.y) * mix(0.085, 0.030, settled));
      vec3 basalt = mix(vec3(0.030, 0.031, 0.034), vec3(0.085, 0.082, 0.078), fine), mud = mix(vec3(0.20, 0.175, 0.135), vec3(0.31, 0.275, 0.215), fine);
      vec3 rock = mix(basalt, mud, settled * (1.0 - 0.75 * near_));
      float stain = cloud(at * 1.3 + 20.0) * 0.6 + cloud(at * 4.7) * 0.4;
      rock = mix(rock, mix(vec3(0.075, 0.052, 0.038), vec3(0.30, 0.125, 0.030), stain), near_ * smoothstep(0.42, 0.68, stain) * 0.85);
      rock = mix(rock, vec3(0.52, 0.50, 0.42), near_ * smoothstep(0.60, 0.76, cloud(at * 2.1 + 50.0) * 0.55 + fine * 0.45) * 0.7);
      vec3 seen = rock * lamplight(vAt, facing, 0.0) * (0.55 + 0.75 * fine);
      gl_FragColor = vec4(seenThrough_(seen, vFar), 1.0);
      ${ENDING}
    }`, { uHeights: { value: table } })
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
  const lumps = lumpiness(seed), knobs = knobbiness(seed + 2), roll = random(seed + 1), positions = [], crusts = [], index = [], mouths = []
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
    const brim = first + rows * sides, throat = positions.length / 3, [topX, topZ] = bent(1)
    for (let i = 0; i < sides; i++) {
      positions.push(lerp(topX, positions[(brim + i) * 3], 0.45), foot + high - 0.75, lerp(topZ, positions[(brim + i) * 3 + 2], 0.45))
      crusts.push(0, 0)
    }
    for (let i = 0; i < sides; i++) index.push(brim + i, throat + i, brim + (i + 1) % sides, brim + (i + 1) % sides, throat + i, throat + (i + 1) % sides)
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
  return { geometry, mouths }
}

const createRock = crust => solid(/* glsl */`
  attribute vec2 crust;
  varying vec2 vCrust;
  void main() {
    vOwn = position;
    vCrust = crust;
    place(modelMatrix * vec4(position, 1.0), normal);
  }`, /* glsl */`
  uniform sampler2D uCrust;
  varying vec2 vCrust;
  vec4 wrapped(vec3 p, vec3 share) {
    vec3 a = texture2D(uCrust, p.zy).rgb, b = texture2D(uCrust, p.xz + 0.37).rgb, c = texture2D(uCrust, p.xy + 0.71).rgb;
    a.xy = a.xy * 2.0 - 1.0; b.xy = b.xy * 2.0 - 1.0; c.xy = c.xy * 2.0 - 1.0;
    return vec4(vec3(0.0, a.y, a.x) * share.x + vec3(b.x, 0.0, b.y) * share.y + vec3(c.xy, 0.0) * share.z, dot(vec3(a.z, b.z, c.z), share));
  }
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
        vFar = length(seen.xyz);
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
        float left = body * (1.0 - smoothstep(0.55, 1.0, r)) * smoothstep(0.0, 0.015, vAge) * pow(1.0 - vAge, 1.5) * 0.78 * smoothstep(0.4, 1.6, vFar);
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
    vec4 at = instanceMatrix * vec4(position, 1.0);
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

function settleLife({ x, z, spires }, heightAt, seed, skins) {
  const roll = random(seed), worms = [], shells = [], place = new THREE.Matrix4(), turn = new THREE.Quaternion(), lean = new THREE.Euler(), ground = (a, b) => heightAt(x + a, z + b)
  const clear = (a, b) => spires.every(([u, v, , girth]) => Math.hypot(a - u, b - v) > girth * 0.95)
  for (const [u, v, , girth] of spires) for (let clump = 0; clump < 3; clump++) {
    const a = roll() * 6.28, out = girth * (1.25 + 0.7 * roll()), cx = u + out * Math.cos(a), cz = v + out * Math.sin(a), tall = 0.55 + 0.75 * roll()
    for (let k = 0; k < 46; k++) {
      const b = roll() * 6.28, r = 0.52 * Math.sqrt(roll()), px = cx + r * Math.cos(b), pz = cz + r * Math.sin(b), high = tall * (1.15 - 0.9 * r) * (0.65 + 0.5 * roll()), thick = 0.75 + 0.5 * roll()
      if (clear(px, pz)) worms.push(place.compose(new THREE.Vector3(px, ground(px, pz) - 0.06, pz), turn.setFromEuler(lean.set(0.75 * r * Math.sin(b) + 0.2 * (roll() - 0.5), roll() * 6.28, -0.75 * r * Math.cos(b) + 0.2 * (roll() - 0.5))), new THREE.Vector3(thick, high, thick)).clone())
    }
  }
  for (let bed = 0; bed < 8; bed++) {
    const a = roll() * 6.28, out = 2.5 + 5 * roll(), cx = out * Math.cos(a), cz = out * Math.sin(a)
    for (let k = 0; k < 34; k++) {
      const b = roll() * 6.28, r = 0.95 * roll(), px = cx + r * Math.cos(b), pz = cz + r * Math.sin(b), long = 0.055 + 0.055 * roll()
      if (clear(px, pz)) shells.push(place.compose(new THREE.Vector3(px, ground(px, pz) + 0.012, pz), turn.setFromEuler(lean.set(roll() * 0.9 - 0.45, roll() * 6.28, roll() * 0.7 - 0.35)), new THREE.Vector3(long, long * 0.42, long * 0.58)).clone())
    }
  }
  const crowd = (geometry, skin, all) => {
    const mesh = new THREE.InstancedMesh(geometry, skin, all.length)
    all.forEach((m, i) => mesh.setMatrixAt(i, m))
    mesh.frustumCulled = false
    return mesh
  }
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
        vFar = length(seen.xyz);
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
  let heights, ground, fields = [], arrived = false
  group.visible = false

  const heightAt = (x, z) => {
    const u = wrap(x / CELL, CELLS), v = wrap(z / CELL, CELLS), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, at = (a, b) => heights[(b % CELLS) * CELLS + a % CELLS]
    return lerp(lerp(at(i, j), at(i + 1, j), f), lerp(at(i, j + 1), at(i + 1, j + 1), f), g)
  }
  const under = (x, z) => heights ? SEABED - heightAt(x + origin.x - anchor.x, z + origin.y - anchor.y) : SEABED
  const each = visit => {
    for (const { x, z, spires, root } of fields) for (const [u, v, high, girth] of spires) visit(nearest(x + u + anchor.x - origin.x), nearest(z + v + anchor.y - origin.y), high + root, girth * 1.2)
  }

  return {
    group, silt,
    load(crust) {
      heights = layFloor()
      ground = createGround(heights)
      const rock = createRock(crust), skins = { worm: wormShape(), wormSkin: createWormSkin(clock), shell: new THREE.SphereGeometry(1, 14, 8), shellSkin: createShellSkin() }
      fields = FIELDS.map((field, i) => {
        const root = heightAt(field.x, field.z), whole = new THREE.Group(), { geometry, mouths } = raiseSpires(field, 31 + 17 * i), spires = new THREE.Mesh(geometry, rock), standing = new THREE.Group()
        spires.frustumCulled = false
        standing.position.y = root
        standing.add(spires, createSmoke(mouths, clock))
        whole.add(standing, ...settleLife(field, heightAt, 5 + i, skins))
        group.add(whole)
        return { ...field, root, whole }
      })
      group.add(ground.mesh, silt.points)
    },
    clear() {
      arrived = false
      silt.clear()
    },
    levelUnder: (x, z) => -under(x, z),
    nearestSpire() {
      let least = Infinity
      each((x, z) => { least = Math.min(least, Math.hypot(x, z)) })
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
        const { x, z, spires: [[u, v]] } = FIELDS[Math.floor(Math.random() * FIELDS.length)], c = Math.cos(ship.heading), s = Math.sin(ship.heading)
        anchor.set(origin.x + VENT_AHEAD * c - x - u, origin.y - VENT_AHEAD * s - z - v)
      }
      group.visible = left < SHOWS_WITHIN
      if (!group.visible) return
      ground.follow(anchor)
      for (const { x, z, whole } of fields) {
        whole.position.set(nearest(x + anchor.x - origin.x), -SEABED, nearest(z + anchor.y - origin.y))
        whole.visible = Math.hypot(whole.position.x, whole.position.z) < NEAR + 10
      }
      silt.advance(dt, drift)
    },
  }
}
