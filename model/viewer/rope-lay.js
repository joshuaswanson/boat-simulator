import * as THREE from 'three'
import { MASTS, deckAt } from './galleon-plan.js'
import { pieces } from './raft-cargo.js'
import { rememberRest } from './raft-skin.js'

const v3 = () => new THREE.Vector3(), TAU = 2 * Math.PI, FORE_AND_AFT = new THREE.Vector3(1, 0, 0)
const RINGS = new Set([648]), LASHINGS = new Set([564, 516]), DRUM = 1260
const WOUND = 0.020, CLOSE = 0.0395, SIDES = 8, STEPS = 22

/** three strands twisted about one another; `vStrand` holds the distance along the rope and the place round it, both in metres */
export const LAID_GLSL = /* glsl */`
    {
      float thick_ = max(length(vStrand.yz), 1e-4), round_ = atan(vStrand.z, vStrand.y) / 6.2831853, close_ = 1.0 - smoothstep(0.22, 0.85, length(fwidth(vShip)) / vStrand.w);
      float across = fract(3.0 * (round_ - vStrand.x / (6.6 * vStrand.w))) * 2.0 - 1.0, hump = sqrt(max(1.0 - 0.96 * across * across, 0.0));
      vec3 fibre = vec3(vStrand.yz / thick_, vStrand.x / vStrand.w * 0.16);
      float yarn = lump(fibre * 5.5) * 0.55 + lump(fibre * 13.0 + 31.0) * 0.45, worn_ = lump(vShip * 2.7) * 0.6 + lump(vShip * 11.0) * 0.4;
      diffuseColor.rgb *= mix(0.80, (0.20 + 0.95 * smoothstep(0.05, 0.85, hump)) * (0.62 + 0.72 * yarn), close_) * (0.72 + 0.52 * worn_);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34))) * vec3(1.16, 1.04, 0.86), 0.35 * smoothstep(0.45, 0.75, worn_));
      float height_ = (hump * 0.42 + 0.10 * yarn) * vStrand.w;
      vec3 dx = dFdx(vShip), dy = dFdy(vShip), along_x = cross(dy, facing_), along_y = cross(facing_, dx);
      float area = dot(dx, along_x);
      vec3 slope = sign(area) * (dFdx(height_) * along_x + dFdy(height_) * along_y) / max(abs(area), 1e-12);
      bump_ -= slope * min(1.0, 1.3 / max(length(slope), 1e-4)) * close_;
    }`

function spread(points, centre) {
  const c = [0, 0, 0, 0, 0, 0]
  for (const p of points) {
    const x = p.x - centre.x, y = p.y - centre.y, z = p.z - centre.z
    ;[x * x, y * y, z * z, x * y, x * z, y * z].forEach((v, i) => { c[i] += v / points.length })
  }
  return c
}
function mainAxis([xx, yy, zz, xy, xz, yz]) {
  const way = v3().set(0.577, 0.601, 0.553)
  for (let i = 0; i < 60; i++) way.set(xx * way.x + xy * way.y + xz * way.z, xy * way.x + yy * way.y + yz * way.z, xz * way.x + yz * way.y + zz * way.z).normalize()
  return way
}
const flatAxis = ([xx, yy, zz, xy, xz, yz]) => { const all = xx + yy + zz; return mainAxis([all - xx, all - yy, all - zz, -xy, -xz, -yz]) }
const middleOf = points => points.reduce((sum, p) => sum.add(p), v3()).divideScalar(points.length)
function frame(way) {
  const side = v3().set(0, 0, 1).cross(way)
  if (side.lengthSq() < 0.01) side.set(1, 0, 0).cross(way)
  return [side.normalize(), v3().crossVectors(way, side)]
}

/** where each corner of a straight or gently hanging rope lies along it and round it */
function alongRope(points) {
  const centre = middleOf(points), way = mainAxis(spread(points, centre)), [side, over] = frame(way), places = points.map(p => v3().subVectors(p, centre)), at = places.map(p => p.dot(way))
  const order = [...at.keys()].sort((a, b) => at[a] - at[b]), wide = Math.max(...order.slice(0, 5).map(i => places[i].distanceTo(places[order[0]]))) / 2 || 0.02, out = [], radii = []
  for (let from = 0; from < order.length;) {
    let to = from + 1
    while (to < order.length && at[order[to]] - at[order[to - 1]] < wide) to++
    const ring = order.slice(from, to), hub = middleOf(ring.map(i => places[i]))
    for (const i of ring) {
      const off = v3().subVectors(places[i], hub), a = Math.atan2(off.dot(over), off.dot(side))
      out[i] = [at[i], a]
      radii.push(Math.hypot(off.dot(over), off.dot(side)))
    }
    from = to
  }
  const thick = Math.max(radii.sort((a, b) => a - b)[radii.length >> 1], 0.006)
  return out.map(([along, a]) => [along, Math.cos(a) * thick, Math.sin(a) * thick, thick])
}

function alongRing(points) {
  const centre = middleOf(points), way = flatAxis(spread(points, centre)), [side, over] = frame(way)
  const places = points.map(p => { const d = v3().subVectors(p, centre); return { up: d.dot(way), a: Math.atan2(d.dot(over), d.dot(side)), far: Math.hypot(d.dot(over), d.dot(side)) } })
  const far = places.map(p => p.far), thick = (Math.max(...far) - Math.min(...far)) / 2, hub = (Math.max(...far) + Math.min(...far)) / 2
  return places.map(({ up, a, far }) => { const turn = Math.atan2(up, far - hub); return [a, Math.cos(turn) * thick, Math.sin(turn) * thick, thick, hub] }).map(([a, c, s, t, hub]) => {
    const lay = 6.6 * t, whole = Math.max(Math.round(TAU * hub * 3 / lay), 1) * lay / 3
    return [a / TAU * whole, c, s, t]
  })
}

/** a rope wound close round a post, in place of the plain band that stood for it */
function windings(points, { turns, girth, axis }) {
  const centre = middleOf(points), way = axis ?? flatAxis(spread(points, centre)), [side, over] = frame(way)
  let low = Infinity, high = -Infinity, out = 0
  for (const p of points) {
    const d = v3().subVectors(p, centre), up = d.dot(way)
    low = Math.min(low, up)
    high = Math.max(high, up)
    out = Math.max(out, d.addScaledVector(way, -up).length())
  }
  const count = turns(high - low), rise = (high - low - 2 * WOUND) / count, wide = girth(centre) + WOUND * 0.9, steps = count * STEPS, shape = { position: [], normal: [], strand: [], index: [] }, hub = v3(), n = v3(), radial = v3()
  for (let i = 0; i <= steps; i++) {
    const a = TAU * i / STEPS, thin = i === 0 || i === steps ? 0.35 : 1
    radial.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a))
    hub.copy(centre).addScaledVector(way, low + WOUND + rise * i / STEPS).addScaledVector(radial, wide + 0.0016 * Math.sin(2.3 * a) + 0.0011 * Math.sin(5.1 * a))
    for (let k = 0; k <= SIDES; k++) {
      const b = TAU * k / SIDES, c = Math.cos(b), s = Math.sin(b)
      n.copy(radial).multiplyScalar(c).addScaledVector(way, s)
      shape.position.push(hub.x + n.x * WOUND * thin, hub.y + n.y * WOUND * thin, hub.z + n.z * WOUND * thin)
      shape.normal.push(n.x, n.y, n.z)
      shape.strand.push(a * wide, c * WOUND, s * WOUND, WOUND)
      if (i && k) { const at = i * (SIDES + 1) + k; shape.index.push(at - SIDES - 2, at - 1, at - SIDES - 1, at - SIDES - 1, at - 1, at) }
    }
  }
  const [a, b, c] = shape.index.slice(-3 * SIDES).map(i => v3().fromArray(shape.position, 3 * i)), facing = v3().subVectors(b, a).cross(v3().subVectors(c, a))
  if (facing.dot(v3().fromArray(shape.normal, 3 * shape.index.at(-3 * SIDES))) < 0) for (let i = 0; i < shape.index.length; i += 3) [shape.index[i + 1], shape.index[i + 2]] = [shape.index[i + 2], shape.index[i + 1]]
  return shape
}

const taper = (profile, w) => {
  const k = Math.max(profile.findIndex(([, at]) => at >= w), 1), [a, from] = profile[k - 1], [b, to] = profile[k]
  return THREE.MathUtils.mapLinear(w, from, to, a, b)
}
const MAST = [[1.05, 0], [1.08, 0.3], [0.92, 0.8], [0.72, 0.86], [0.70, 1]], BOWSPRIT = [[0.30, 0], [0.29, 0.4], [0.20, 0.72], [0.12, 1]]
/** how thick the mast or bowsprit is at a place along it */
function sparGirth({ x, y }) {
  if (x > 13) return taper(BOWSPRIT, (x - 13.2) / 12.4)
  const [name, mast] = Object.entries(MASTS).find(([, mast]) => Math.abs(mast.x - x) < 0.5), foot = deckAt(mast.x) - 0.05
  return (name === 'mizzen' ? 0.22 : 0.30) * taper(MAST, (y - foot) / (mast.top + 1.9 - foot))
}
const LASHED = { turns: () => 4, girth: sparGirth }, DRUMMED = { turns: long => Math.round(long / CLOSE), girth: () => 0.17, axis: FORE_AND_AFT }

/** gives every rope in `part` the course of its strands, and returns a mesh of the ones it had to wind afresh */
export function layRope(part) {
  rememberRest(part)
  const { geometry } = part, { rest, uv1 } = geometry.attributes, strand = new Float32Array(4 * rest.count), kept = [], wound = { position: [], normal: [], strand: [], uv1: [], index: [] }, drum = []
  const read = corners => { const own = [...new Set(corners)]; return { own, points: own.map(i => v3().fromBufferAttribute(rest, i)) } }
  function wind({ own, points }, how) {
    const shape = windings(points, how), base = wound.position.length / 3, spot = v3()
    for (const key of ['position', 'normal', 'strand']) for (const value of shape[key]) wound[key].push(value)
    for (const i of shape.index) wound.index.push(base + i)
    for (let i = 0; i < shape.position.length; i += 3) {
      spot.fromArray(shape.position, i)
      const near = own[points.reduce((best, p, k) => p.distanceToSquared(spot) < points[best].distanceToSquared(spot) ? k : best, 0)]
      wound.uv1.push(uv1.getX(near), uv1.getY(near))
    }
  }
  for (const { corners } of pieces(part)) {
    if (LASHINGS.has(corners.length)) { wind(read(corners), LASHED); continue }
    if (corners.length === DRUM) { drum.push(...corners); continue }
    for (const corner of corners) kept.push(corner)
    if (corners.length > 5000) continue
    const { own, points } = read(corners), laid = RINGS.has(corners.length) ? alongRing(points) : alongRope(points)
    own.forEach((i, k) => strand.set(laid[k], 4 * i))
  }
  if (drum.length) wind(read(drum), DRUMMED)
  geometry.setAttribute('strand', new THREE.BufferAttribute(strand, 4))
  geometry.setIndex(kept)
  if (!wound.index.length) return null
  const own = new THREE.BufferGeometry()
  for (const [key, size] of [['position', 3], ['normal', 3], ['strand', 4], ['uv1', 2]]) own.setAttribute(key, new THREE.Float32BufferAttribute(wound[key], size))
  own.setIndex(wound.index)
  const mesh = new THREE.Mesh(own, part.material)
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  return mesh
}
