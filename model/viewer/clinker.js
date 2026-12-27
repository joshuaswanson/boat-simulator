import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
export const LENGTH = 3.2, MIDDLE = 1.5
export const ROWLOCK = new THREE.Vector3(1.28, 0.555, 0.655)
export const OAR = { inboard: 0.56, outboard: 1.62 }
const STRAKES = 7, THICK = 0.011, LAP = 0.026
const RIBS = Array.from({ length: 13 }, (_, i) => 0.17 + 0.222 * i)

const curve = rows => t => {
  let i = 1
  while (i < rows.length - 1 && rows[i][0] < t) i++
  const at = k => rows[clamp(k, 0, rows.length - 1)], [a, u] = at(i - 1), [b, v] = at(i), slope = k => (at(k + 1)[1] - at(k - 1)[1]) / (at(k + 1)[0] - at(k - 1)[0])
  const h = b - a, f = clamp((t - a) / h, 0, 1), g = f * f, c = g * f
  return u * (2 * c - 3 * g + 1) + slope(i - 1) * h * (c - 2 * g + f) + v * (3 * g - 2 * c) + slope(i) * h * (c - g)
}
const breadth = curve([[0, 0.45], [0.15, 0.555], [0.35, 0.645], [0.5, 0.65], [0.68, 0.57], [0.84, 0.385], [0.94, 0.19], [1, 0.006]])
const sheerAt = curve([[0, 0.535], [0.2, 0.485], [0.42, 0.465], [0.65, 0.50], [0.85, 0.58], [1, 0.67]])
const keelAt = curve([[0, 0.085], [0.2, 0.035], [0.45, 0.02], [0.7, 0.045], [0.86, 0.11], [0.94, 0.20], [0.985, 0.36], [1, 0.47]])

export function section(x, s, out = {}) {
  const t = clamp(x / LENGTH, 0, 1), a = s * Math.PI / 2, fine = smoothstep(t, 0.55, 1), low = keelAt(t)
  out.z = breadth(t) * Math.sin(a) ** lerp(0.86, 1.3, fine)
  out.y = low + (sheerAt(t) - low) * (1 - Math.cos(a)) ** lerp(1.12, 0.78, fine)
  return out
}
const p = {}, q = {}
function skin(x, s, off, side) {
  section(x, Math.max(s - 0.01, 0.0005), p)
  section(x, Math.min(s + 0.01, 1), q)
  const dy = q.y - p.y, dz = q.z - p.z, n = Math.hypot(dy, dz) || 1
  section(x, Math.max(s, 0), p)
  return [x, p.y - off * dz / n, side * (p.z + off * dy / n)]
}
const outward = (x, s, side) => { const a = skin(x, s, 0, side), b = skin(x, s, 1, side); return b.map((c, k) => c - a[k]) }
function solve(x, wanted, key) {
  let a = 0, b = 1
  for (let i = 0; i < 18; i++) { const s = (a + b) / 2; if (section(x, s, p)[key] < wanted) a = s; else b = s }
  return (a + b) / 2
}
export const hullHalf = (x, y) => y < section(x, 0, p).y ? 0 : y >= sheerAt(clamp(x / LENGTH, 0, 1)) ? breadth(clamp(x / LENGTH, 0, 1)) : section(x, solve(x, y, 'y'), p).z
export const floorAt = (x, z) => Math.abs(z) >= breadth(clamp(x / LENGTH, 0, 1)) ? sheerAt(clamp(x / LENGTH, 0, 1)) : section(x, solve(x, Math.abs(z), 'z'), p).y + THICK
export const railAt = x => sheerAt(clamp(x / LENGTH, 0, 1))
export const beamAt = x => breadth(clamp(x / LENGTH, 0, 1))

export function tables() {
  const columns = 96, rows = 40, bottom = 0, top = 0.75, half = [], sheer = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
    const x = LENGTH * c / (columns - 1), y = bottom + (top - bottom) * r / (rows - 1)
    half.push(y < section(x, 0, p).y ? 0 : y >= railAt(x) ? beamAt(x) : section(x, solve(x, y, 'y'), p).z + 1.6 * THICK)
  }
  for (let c = 0; c < columns; c++) sheer.push(railAt(LENGTH * c / (columns - 1)) + 0.05)
  const cell = 0.05, start = -0.05, across = 31, along = 68, floor = []
  for (let r = 0; r < across; r++) for (let c = 0; c < along; c++) floor.push(Math.round(1000 * floorAt(start + cell * c, cell * (r - (across - 1) / 2))))
  return {
    hull: { length: LENGTH, bottom, top, columns, rows, half, sheer },
    deck: { cell, start, columns: along, rows: across, top: floor, below: floor, hooded: floor.map(() => 0) },
  }
}

const CEDAR = [0.50, 0.265, 0.115], OAK = [0.40, 0.235, 0.115], SPRUCE = [0.66, 0.46, 0.255], PAINT = [0.035, 0.115, 0.105]

function finish(position, normal, grain, index, colour) {
  const g = new THREE.BufferGeometry(), tint = Array.from({ length: position.length / 3 }, () => colour).flat()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  if (normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setAttribute('grain', new THREE.Float32BufferAttribute(grain, 4))
  g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 3))
  g.setAttribute('seam', new THREE.Float32BufferAttribute(new Float32Array(position.length / 3), 1))
  g.setIndex(index)
  if (!normal) g.computeVertexNormals()
  return g
}

function sheet(at, along, across, flip, colour, painted, seed) {
  const position = [], grain = [], index = []
  for (let i = 0; i <= along; i++) for (let j = 0; j <= across; j++) {
    const [xyz, g] = at(i / along, j / across)
    position.push(...xyz)
    grain.push(...g, seed, painted ? 1 : 0)
  }
  for (let i = 0; i < along; i++) for (let j = 0; j < across; j++) {
    const a = i * (across + 1) + j, b = a + 1, c = a + across + 1, d = c + 1
    index.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
  }
  return finish(position, null, grain, index, colour)
}

function strake(j, side, from, to) {
  const seed = j * 3.17 + (side > 0 ? 0 : 40) + 0.5, sheerStrake = j === STRAKES - 1, colour = sheerStrake ? PAINT : CEDAR
  const at = (u, v, face) => {
    const x = lerp(from, to, u), s = lerp(j ? j / STRAKES - LAP : 0.012, (j + 1) / STRAKES, v), nib = 1 - 0.85 * smoothstep(x, LENGTH - 0.28, LENGTH - 0.03)
    return [skin(x, s, THICK * (1 - v) * nib + (face ? THICK : 0), side), [x, 0.16 * v + j * 0.31]]
  }
  const flip = side > 0, long = 36
  const face = sheet((u, v) => at(u, v, 1), long, 8, !flip, colour, sheerStrake, seed)
  if (!sheerStrake) face.attributes.seam.array.forEach((_, i, seams) => { seams[i] = (i % 9) / 8 })
  return mergeGeometries([
    face,
    sheet((u, v) => at(u, v, 0), long, 5, flip, CEDAR, false, seed + 0.2),
    sheet((u, v) => at(u, 0, v), long, 1, flip, colour, sheerStrake, seed),
    sheet((u, v) => at(u, 1, v), long, 1, !flip, CEDAR, false, seed),
    sheet((u, v) => at(0, u, v), 5, 1, !flip, CEDAR, false, seed),
    sheet((u, v) => at(1, u, v), 5, 1, flip, CEDAR, false, seed),
  ])
}

const squarish = (n, power) => Array.from({ length: n }, (_, i) => {
  const a = 2 * Math.PI * (i + 0.5) / n, c = Math.cos(a), d = Math.sin(a), x = Math.sign(c) * Math.abs(c) ** power, y = Math.sign(d) * Math.abs(d) ** power
  const nx = Math.sign(x) * Math.abs(x) ** (2 / power - 1), ny = Math.sign(y) * Math.abs(y) ** (2 / power - 1), size = Math.hypot(nx, ny)
  return [x, y, nx / size, ny / size]
})
const PLANK = squarish(20, 0.22), POLE = squarish(14, 1)
const Z = [0, 0, 1], Y = [0, 1, 0], X = [1, 0, 0]

const chance = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }

function sweep(stations, colour, seed, { profile = PLANK, painted = false, splinters = [0, 0] } = {}) {
  const position = [], normal = [], grain = [], index = [], n = profile.length, v3 = a => new THREE.Vector3(...a)
  let run = 0
  const along = i => v3(stations[Math.min(i + 1, stations.length - 1)].at).sub(v3(stations[Math.max(i - 1, 0)].at)).normalize().toArray()
  const ends = new Map([[stations[0], [along(0), -splinters[0]]], [stations.at(-1), [along(stations.length - 1), splinters[1]]]])
  const put = (st, [a, b, na, nb], direction) => {
    const { at, u, v, w, h } = st, [way, torn] = ends.get(st) ?? [Z, 0], jag = torn * (chance(Math.round(a * 9) * 3.1 + Math.round(b * 9) * 7.7 + seed) - 0.35)
    position.push(...at.map((c, k) => c + a * w * u[k] + b * h * v[k] + jag * way[k]))
    normal.push(...(direction ?? v3(u).multiplyScalar(na / Math.max(w, 1e-3)).addScaledVector(v3(v), nb / Math.max(h, 1e-3)).normalize().toArray()))
    grain.push(run, a * w + b * h * 0.6, seed, painted ? 1 : 0)
  }
  const forward = v3(stations[1].at).sub(v3(stations[0].at)), turned = v3(stations[0].u).cross(v3(stations[0].v)).dot(forward) > 0
  stations.forEach((st, i) => {
    if (i) run += v3(st.at).distanceTo(v3(stations[i - 1].at))
    for (const point of profile) put(st, point)
  })
  for (let i = 0; i < stations.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n
    index.push(...(turned ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
  }
  for (const end of [0, stations.length - 1]) {
    const from = position.length / 3, out = v3(stations[end ? end : 1].at).sub(v3(stations[end ? end - 1 : 0].at)).normalize().multiplyScalar(end ? 1 : -1).toArray()
    for (const point of profile) put(stations[end], point, out)
    for (let j = 1; j < n - 1; j++) index.push(...(turned === Boolean(end) ? [from, from + j, from + j + 1] : [from, from + j + 1, from + j]))
  }
  return finish(position, normal, grain, index, colour)
}
const steps = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => lerp(from, to, i / n))
const board = (from, to, n, at, w, h, colour, seed, options) => sweep(steps(from, to, n).map(x => ({ at: at(x), u: Z, v: Y, w: typeof w === 'function' ? w(x) : w, h: typeof h === 'function' ? h(x) : h })), colour, seed, options)

function keel(from = 0.01, to = 2.86, options) {
  const under = x => x < 1.5 ? -0.012 : lerp(-0.012, keelAt(x / LENGTH) - 0.03, smoothstep(x, 1.5, 2.3)), over = x => keelAt(x / LENGTH) + 0.004
  return board(from, to, 40, x => [x, (under(x) + over(x)) / 2, 0], 0.012, x => (over(x) - under(x)) / 2, OAK, 90, options)
}
const keelson = (from = 0.004, to = 2.98, options) => board(from, to, 40, x => [x, section(x, 0, p).y + 0.014, 0], x => 0.045 * (1 - 0.7 * smoothstep(x, 2.4, 2.98)), 0.012, OAK, 92, options)
function stem() {
  const line = [...steps(2.78, 3.196, 26).map(x => [x, keelAt(x / LENGTH), 0]), ...steps(0.5, 0.695, 4).map(y => [3.2 + 0.02 * (y - 0.47), y, 0])]
  return sweep(line.map((at, i) => {
    const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy), v = [dy / n, -dx / n, 0]
    return { at: at.map((c, k) => c + 0.008 * v[k]), u: Z, v, w: 0.021, h: 0.03 }
  }), OAK, 91)
}
const RIB_LINE = [...steps(1, 0.03, 16).map(s => [s, -1]), ...steps(0.03, 1, 16).map(s => [s, 1])]
function rib(x, i, from = 0, to = RIB_LINE.length, options) {
  return sweep(RIB_LINE.slice(from, to).map(([s, side]) => {
    const at = skin(x, s, -0.005, side), out = skin(x, s, 0.005, side)
    return { at, u: X, v: at.map((c, k) => (out[k] - c) * 100), w: 0.0135, h: 0.0065 }
  }), OAK, 100 + i, options)
}
const atHeight = (x, y) => section(x, solve(x, y, 'y'), p).z
const SEAT = 0.315
const seat = (x, w, seed) => {
  const half = atHeight(x, SEAT)
  return fitted(sweep(steps(-half, half, 8).map(z => ({ at: [x, SEAT, z], u: X, v: Y, w, h: 0.011 })), CEDAR, seed), half)
}
function fitted(plank, half) {
  const { position, normal } = plank.attributes, reach = (x, y) => (atHeight(x, y) + 0.001) / half, e = 0.004, n = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), k = reach(x, y)
    n.fromBufferAttribute(normal, i)
    const across = n.z / k
    n.set(n.x - z * (reach(x + e, y) - reach(x - e, y)) / (2 * e) * across, n.y - z * (reach(x, y + e) - reach(x, y - e)) / (2 * e) * across, across).normalize()
    position.setZ(i, z * k)
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  return plank
}
const FLOORBOARDS = 5, FLOOR_GAP = 0.012
const floorHalf = x => atHeight(x, section(x, 0, p).y + 0.038)
const floorboard = i => {
  const middle = x => i * 2 * floorHalf(x) / FLOORBOARDS, half = x => floorHalf(x) / FLOORBOARDS - FLOOR_GAP / 2
  return board(0.32, 2.5, 32, x => [x, floorAt(x, Math.abs(middle(x)) + half(x)) + 0.015, middle(x)], half, 0.006, CEDAR, 122 + i)
}
const riser = (side, from = 0.16, to = 2.66, options) => sweep(steps(from, to, 24).map(x => ({ at: [x, SEAT - 0.032, side * (atHeight(x, SEAT - 0.032) - 0.014)], u: Z, v: Y, w: 0.007, h: 0.02 })), OAK, 130 + side, options)

function transom() {
  const foot = keelAt(0) - 0.03, head = sheerAt(0), thick = 0.021
  const at = (u, v, x) => {
    const y = lerp(foot, head, v), half = atHeight(0, lerp(keelAt(0) + 0.0005, head, v)) + 2 * THICK + 0.005, across = 2 * u - 1
    return [[x, y + 0.035 * v * (1 - across * across), across * half], [across * half, y * 1.4]]
  }
  return mergeGeometries([
    sheet((u, v) => at(u, v ** 1.6, -thick), 20, 16, true, OAK, false, 140), sheet((u, v) => at(u, v ** 1.6, 0.002), 20, 16, false, OAK, false, 141),
    sheet((u, v) => at(u, 1, lerp(-thick, 0.002, v)), 20, 1, true, OAK, false, 140),
    ...[0, 1].map(e => sheet((u, v) => at(e, u ** 1.6, lerp(-thick, 0.002, v)), 16, 1, e === 0, OAK, false, 140)),
  ])
}
function rail(side) {
  const along = (off, from, to, w, h, seed) => sweep(steps(from, to, 40).map(x => { const [a, b, c] = skin(x, 1, off, side); return { at: [a, b - 0.009, c], u: Z, v: Y, w, h } }), OAK, seed + side)
  const { x, y, z } = ROWLOCK
  return mergeGeometries([along(0.0145, -0.021, 3.2, 0.0175, 0.017, 150), along(-0.010, 0.004, 3.12, 0.011, 0.015, 155), sweep(steps(x - 0.13, x + 0.13, 6).map((a, i) => ({ at: [a, railAt(a) + 0.013, side * (beamAt(a) + 0.001)], u: Z, v: Y, w: 0.034, h: i % 6 ? 0.012 : 0.004 })), OAK, 160 + side)])
}
const breasthook = () => board(2.84, 3.17, 8, x => [x, railAt(x) - 0.002, 0], x => Math.max(beamAt(x) - 0.004, 0.012), 0.010, OAK, 170)

function rivets(j, side, from, to) {
  const heads = [], dome = new THREE.SphereGeometry(0.0042, 7, 4, 0, 2 * Math.PI, 0, Math.PI / 2)
  for (const x of RIBS) {
    if (x < from || x > Math.min(to, 3.05)) continue
    const s = j / STRAKES - LAP / 2
    for (const face of [2 * THICK, -0.0105]) {
      const at = skin(x, s, face, side), out = skin(x, s, face + Math.sign(face) * 0.01, side)
      heads.push(dome.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...out).sub(new THREE.Vector3(...at)).normalize())).translate(...at))
    }
  }
  return heads.length ? mergeGeometries(heads) : null
}

function rowlock() {
  const horn = new THREE.TorusGeometry(0.031, 0.0062, 8, 20, Math.PI * 1.25).rotateZ(Math.PI * 0.875).scale(1, 1.15, 1)
  return mergeGeometries([horn, new THREE.CylinderGeometry(0.0065, 0.0065, 0.05, 10).translate(0, -0.055, 0), new THREE.CylinderGeometry(0.016, 0.018, 0.008, 14).translate(0, -0.044, 0)])
}

function oar(seed) {
  const pole = (from, to, w, h, n, colour, options) => sweep(steps(from, to, n).map(z => ({ at: [0, 0, z], u: X, v: Y, w: w(z), h: h(z) })), colour, seed, { profile: POLE, ...options })
  const { inboard, outboard } = OAR, blade = outboard - 0.56
  const slim = z => lerp(0.0215, 0.017, smoothstep(z, 0.2, blade))
  const broad = z => lerp(0.017, 0.066, smoothstep(z, blade - 0.08, blade + 0.24)) * (1 - 0.42 * smoothstep(z, outboard - 0.05, outboard)), thin = z => lerp(0.017, 0.0055, smoothstep(z, blade - 0.08, blade + 0.2))
  return mergeGeometries([
    pole(-inboard, -inboard + 0.13, () => 0.0165, () => 0.0165, 3, SPRUCE), pole(-inboard + 0.13, blade - 0.08, slim, slim, 16, SPRUCE),
    pole(-0.09, 0.1, () => 0.0245, () => 0.0245, 2, [0.10, 0.045, 0.02], { painted: true }),
    pole(blade - 0.08, outboard - 0.14, thin, broad, 18, SPRUCE), pole(outboard - 0.14, outboard, z => thin(z) + 0.0004, z => broad(z) + 0.0004, 8, PAINT, { painted: true }),
  ])
}

function painter() {
  const points = [[3.12, 0.60, 0], [3.0, 0.52, 0.02], [2.86, 0.33, 0.05]]
  for (let i = 0; i <= 60; i++) { const a = i / 60 * 4.3 * 2 * Math.PI, r = 0.13 - 0.011 * i / 12; points.push([2.68 + r * Math.cos(a), 0.215 + 0.011 * i / 14 + 0.05 * Math.abs(Math.sin(a)) * r * 6, r * Math.sin(a)]) }
  const path = new THREE.CatmullRomCurve3(points.map(a => new THREE.Vector3(...a))), g = new THREE.TubeGeometry(path, 420, 0.0062, 7)
  const uv = g.attributes.uv, n = uv.count, length = path.getLength()
  g.setAttribute('grain', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [uv.getX(i) * length, uv.getY(i), 180, 2]).flat(), 4))
  g.setAttribute('tint', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [0.55, 0.47, 0.34]).flat(), 3))
  g.setAttribute('seam', new THREE.Float32BufferAttribute(new Float32Array(n), 1))
  g.deleteAttribute('uv')
  return g
}

export const damp = { uDamp: { value: 0 } }
const NOISE = /* glsl */`
  float hashed(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hashed(i), hashed(i + vec2(1, 0)), f.x), mix(hashed(i + vec2(0, 1)), hashed(i + 1.0), f.x), f.y); }`

function timber() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, side: THREE.DoubleSide })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, damp)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 grain; attribute vec3 tint; varying vec4 vGrain; varying vec3 vTint; varying vec3 vPlace; attribute float seam; varying float vSeam;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = grain; vTint = tint; vPlace = position; vSeam = seam;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vGrain; varying vec3 vTint, vPlace; varying float vSeam; uniform float uDamp;\n${NOISE}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec2 g = vGrain.xy + vec2(vGrain.z * 7.3, vGrain.z * 1.9);
        float far = length(vViewPosition), fine = 1.0 - smoothstep(2.0, 9.0, far);
        float wander = noise2(vec2(g.x * 1.3, g.y * 11.0)) + 0.45 * noise2(vec2(g.x * 3.1, g.y * 26.0)), tight = 170.0 + 190.0 * hashed(vec2(floor(vGrain.z * 10.0), 8.0));
        float rings = 0.5 + 0.5 * sin(g.y * tight + wander * 24.0), fibre = noise2(vec2(g.x * 9.0, g.y * 900.0)), pore = smoothstep(0.72, 0.95, noise2(vec2(g.x * 24.0, g.y * 1500.0)));
        float board = 0.80 + 0.42 * hashed(vec2(floor(vGrain.z * 10.0), 3.0)), blotch = noise2(vec2(g.x * 2.0, g.y * 5.0));
        vec3 bare = vTint * board * mix(0.93, mix(0.82, 1.08, rings * noise2(vec2(g.x * 1.7, g.y * 40.0) + 5.0) * 1.6) * mix(0.88, 1.1, fibre) * (1.0 - 0.35 * pore), 0.35 + 0.65 * fine) * mix(0.86, 1.12, blotch);
        bare = mix(bare, bare * vec3(1.12, 0.94, 0.78), 0.5 * rings);
        vec3 coated = vTint * mix(0.94, 1.05, fibre * fine) * mix(0.92, 1.06, blotch);
        float strand = 0.5 + 0.5 * sin((vGrain.y * 3.0 + vGrain.x * 95.0) * 6.2832);
        diffuseColor.rgb = vGrain.w > 1.5 ? vTint * mix(0.5, 1.15, mix(0.6, strand, fine)) : vGrain.w > 0.5 ? coated : bare;
        if (vSeam > 0.0) diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(0.62, 0.80, vSeam));
        float wet = max(clamp(uDamp * 1.5 - 0.5 * blotch, 0.0, 1.0), 1.0 - smoothstep(0.10, 0.17, vPlace.y + 0.05 * blotch));
        diffuseColor.rgb *= mix(vec3(1.0), vGrain.w > 0.5 && vGrain.w < 1.5 ? vec3(0.92) : vec3(0.66, 0.58, 0.52), wet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(0.52, 0.62, rings) - (vGrain.w == 1.0 ? 0.18 : 0.0), 0.16 + 0.12 * blotch, wet);')
  }
  return material
}

const KEEL_BREAKS = 1.42, UNBRACED = 0.36
const standing = pieces => pieces.filter(p => !p.adrift).length / pieces.length
export const holdsUntil = ({ strength, planks, ribs }) => strength * (planks ? UNBRACED + 0.9 * standing(planks) ** 3 : ribs ? 0.2 + 0.8 * Math.min(1.5 * standing(ribs), 1) : 1)

export function buildClinker() {
  const wood = timber(), bronze = new THREE.MeshStandardMaterial({ color: 0xa9824a, metalness: 1, roughness: 0.34 }), copper = new THREE.MeshStandardMaterial({ color: 0xa5623c, metalness: 1, roughness: 0.42 })
  const group = new THREE.Group(), pieces = []
  const mesh = (geometry, material = wood) => {
    const m = new THREE.Mesh(geometry, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
  const piece = (kind, strength, flat, ...meshes) => {
    const g = new THREE.Group()
    g.add(...meshes)
    group.add(g)
    pieces.push({ kind, strength, flat: new THREE.Vector3(...flat).normalize(), group: g, parent: group, home: new THREE.Vector3() })
    return g
  }
  const sound = mesh(mergeGeometries([keel(), keelson(), stem(), ...RIBS.map((x, i) => rib(x, i)), riser(-1), riser(1)])), timbers = new THREE.Group()
  timbers.visible = false
  group.add(sound, timbers)
  const strut = (parent, grit, flat, braces, ...geometries) => {
    const g = piece('frame', grit, flat, ...geometries.map(geometry => mesh(geometry)))
    parent.add(g)
    Object.assign(pieces.at(-1), { parent, braces })
    return g
  }
  const bothSides = [-1, 1], aft = mesh(mergeGeometries([keel(0.01, KEEL_BREAKS, { splinters: [0, 0.16] }), keelson(0.004, KEEL_BREAKS - 0.09, { splinters: [0, 0.2] })]))
  timbers.add(aft)
  const fore = strut(timbers, 1.12, Z, { sides: bothSides, from: 0, to: LENGTH }, keel(KEEL_BREAKS, 2.86, { splinters: [0.12, 0] }), keelson(KEEL_BREAKS - 0.09, 2.98, { splinters: [0.14, 0] }))
  strut(fore, 1.0, Z, { sides: bothSides, from: 2.2, to: LENGTH }, stem())
  RIBS.forEach((x, i) => {
    const port = 6 + Math.floor(6 * chance(i + 1)), starboard = RIB_LINE.length - 6 - Math.floor(6 * chance(i + 31)), floor = x > KEEL_BREAKS ? fore : timbers
    strut(timbers, 0.78 + 0.3 * chance(i + 61), X, { sides: [-1], from: x, to: x, arm: true }, rib(x, i, 0, port + 1, { splinters: [0, 0.07] }))
    strut(timbers, 0.78 + 0.3 * chance(i + 91), X, { sides: [1], from: x, to: x, arm: true }, rib(x, i, starboard, RIB_LINE.length, { splinters: [0.07, 0] }))
    strut(floor, 1.0 + 0.4 * chance(i + 121), X, { sides: bothSides, from: x, to: x }, rib(x, i, port, starboard + 1, { splinters: [0.06, 0.06] }))
  })
  for (const side of bothSides) {
    const snap = 1.3 + 0.3 * side * chance(side + 151)
    strut(timbers, 0.8, Z, { sides: [side], from: 0.16, to: snap }, riser(side, 0.16, snap, { splinters: [0, 0.12] }))
    strut(timbers, 0.86, Z, { sides: [side], from: snap, to: 2.66 }, riser(side, snap, 2.66, { splinters: [0.12, 0] }))
  }
  for (const side of [-1, 1]) for (let j = 0; j < STRAKES; j++) {
    const joint = 1.5 + 0.37 * (j % 3 - 1)
    for (const [from, to] of [[0, joint], [joint, LENGTH - 0.004]]) {
      const heads = j ? rivets(j, side, from, to) : null
      piece('plank', 0.35 + 0.6 * Math.abs(Math.sin(j * 7.7 + side * 2.1 + from * 5)), outward((from + to) / 2, (j + 0.5) / STRAKES, side), mesh(strake(j, side, from, to)), ...(heads ? [mesh(heads, copper)] : []))
      pieces.at(-1).spans = { side, from, to }
    }
  }
  piece('plank', 0.8, X, mesh(transom()))
  for (const side of [-1, 1]) {
    const lock = mesh(rowlock(), bronze)
    lock.position.set(ROWLOCK.x, ROWLOCK.y, side * ROWLOCK.z)
    piece('rail', 0.75 + 0.1 * side, Y, mesh(rail(side)), lock)
  }
  piece('trim', 0.7, Y, mesh(breasthook()))
  ;[[0.30, 0.15, 111], [1.58, 0.115, 112], [2.42, 0.11, 113]].forEach(([x, w, seed], i) => piece('trim', 0.4 + 0.13 * i, Y, mesh(seat(x, w, seed))))
  piece('trim', 0.3, Y, mesh(mergeGeometries([-2, -1, 0, 1, 2].map(floorboard))))
  piece('trim', 0.45, Y, mesh(painter()))
  const oars = [-1, 1].map(side => {
    const g = piece('oar', 0.24 + 0.05 * side, X, mesh(oar(190 + side)))
    g.position.set(ROWLOCK.x, ROWLOCK.y, side * ROWLOCK.z)
    g.rotation.order = 'YXZ'
    pieces.at(-1).home.copy(g.position)
    return g
  })
  for (const p of pieces) if (p.braces) p.planks = pieces.filter(({ spans }) => spans && p.braces.sides.includes(spans.side) && spans.from <= p.braces.to && spans.to >= p.braces.from)
  const arms = pieces.filter(p => p.braces?.arm)
  for (const p of pieces) if (p.kind === 'plank' || p.kind === 'rail') {
    const { side, from, to } = p.spans ?? { from: 0, to: LENGTH }
    p.ribs = arms.filter(({ braces }) => (!side || braces.sides[0] === side) && braces.from >= from && braces.to <= to)
  }
  const showFrame = broken => { sound.visible = !broken; timbers.visible = broken }
  return { group, pieces, oars, showFrame }
}
