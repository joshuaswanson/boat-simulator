import * as THREE from 'three'
import { level } from './level.js'
import { CROWN, QUAY, nearest, plan } from './venice-land.js'

const { max, min, hypot, abs, ceil, sign } = Math, SIDE = 64, CHIMNEYS = 1.2, WALL_THICK = 0.3
const square = (x, z, nx, nz, along, across) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * along * nx - b * across * nz, z + a * along * nz + b * across * nx])
const paired = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]])

/** everything tall enough to stand between the eye and the boat; each is known by its place in this list, from 1 */
const standing = [], numbered = (things, outline) => things.map(thing => standing.push(outline(thing)))
const { church, tower } = plan
export const HOUSES = numbered(plan.houses, ({ r, h, e }) => {
  const points = paired(r), x = points.reduce((s, p) => s + p[0], 0) / points.length, z = points.reduce((s, p) => s + p[1], 0) / points.length
  return { points, eaves: h, low: QUAY, high: h + 0.4 * min(...points.map((p, i) => abs((p[0] - x) * e[i][2] + (p[1] - z) * e[i][3]))) + CHIMNEYS }
})
export const BRIDGES = numbered(plan.bridges, bridge => bridge).map((id, k) => {
  const { x, z, nx, nz, span, wide } = plan.bridges[k]
  standing[id - 1] = { points: square(x, z, nx, nz, span / 2 + 2.5, wide / 2 + 0.1), low: CROWN - 0.9, high: CROWN + 1.6, get fallen() { return plan.bridges[k].fallen } }
  return id
})
export const WALLS = numbered(plan.walls, ([ax, az, bx, bz]) => { const long = hypot(bx - ax, bz - az); return { points: square((ax + bx) / 2, (az + bz) / 2, (bx - ax) / long, (bz - az) / long, long / 2, WALL_THICK), low: QUAY, high: QUAY + 3.2 } })
export const TREES = numbered(paired(plan.gardens), ([x, z]) => ({ points: square(x, z, 1, 0, 2.4, 2.4), low: QUAY, high: QUAY + 8.5 }))
export const [CHURCH] = numbered([church], ({ x, z, long, wide, high }) => ({ points: square(x, z, 0, 1, long / 2 + 2, wide / 2 + 0.3), low: QUAY, high: high + 17 }))
export const [TOWER] = numbered([tower], ({ x, z, wide, high }) => ({ points: square(x, z, 1, 0, wide / 2 + 0.5, wide / 2 + 0.5), low: QUAY, high: high + 9 }))
for (const one of standing) {
  one.x = one.points.reduce((s, p) => s + p[0], 0) / one.points.length
  one.z = one.points.reduce((s, p) => s + p[1], 0) / one.points.length
  one.round = max(...one.points.map(([x, z]) => hypot(x - one.x, z - one.z)))
}

const gone = Object.assign(new THREE.DataTexture(new Uint8Array(SIDE * ceil((standing.length + 1) / SIDE)), SIDE, ceil((standing.length + 1) / SIDE), THREE.RedFormat), { needsUpdate: true })
export const sight = { uGone: { value: gone }, uSeenThrough: { value: 0 } }

/** the house whose wall is nearest to a place */
export function houseAt(x, z) {
  let found = 0, least = Infinity
  for (const id of HOUSES) {
    const one = standing[id - 1]
    if (hypot(nearest(x - one.x), nearest(z - one.z)) > one.round + 1) continue
    const px = one.x + nearest(x - one.x), pz = one.z + nearest(z - one.z)
    one.points.forEach(([ax, az], i) => {
      const [bx, bz] = one.points[(i + 1) % one.points.length], dx = bx - ax, dz = bz - az, t = min(max(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0), 1), far = hypot(px - ax - t * dx, pz - az - t * dz)
      if (far < least) { least = far; found = id }
    })
  }
  return found
}

function holds(points, x, z) {
  let within = false
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length]
    if (az > z !== bz > z && x < ax + (bx - ax) * (z - az) / (bz - az)) within = !within
  })
  return within
}
const PITCH = 0.4, KINDS = [[HOUSES, 'house'], [BRIDGES, 'bridge'], [WALLS, 'wall'], [TREES, 'tree'], [[CHURCH, TOWER], 'house']].flatMap(([ids, kind]) => ids.map(id => [id, kind]))
/** What stands at a height over a place: its kind, its number, and the side of it nearest to there with the way that looks. */
export function standingAt(x, y, z) {
  for (const [id, kind] of KINDS) {
    const one = standing[id - 1]
    if (one.fallen || y < one.low || y > one.high || hypot(nearest(x - one.x), nearest(z - one.z)) > one.round) continue
    const px = one.x + nearest(x - one.x), pz = one.z + nearest(z - one.z)
    if (!holds(one.points, px, pz)) continue
    let side = null
    one.points.forEach(([ax, az], i) => {
      const [bx, bz] = one.points[(i + 1) % one.points.length], dx = bx - ax, dz = bz - az, t = min(max(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz), 0), 1), ox = ax + t * dx - px, oz = az + t * dz - pz, far = hypot(ox, oz)
      if (!side || far < side.far) { const turned = (one.x - ax) * dz - (one.z - az) * dx > 0 ? -1 : 1, long = hypot(dx, dz); side = { far, x: x + ox, z: z + oz, nx: turned * dz / long, nz: -turned * dx / long } }
    })
    if (one.eaves && y > one.eaves + PITCH * side.far) continue
    return { id, kind, onRoof: Boolean(one.eaves) && y > one.eaves - 0.1, which: kind === 'bridge' ? BRIDGES.indexOf(id) : 0, ...side }
  }
  return null
}

/** whether something stands across the line from (x0, y0, z0) to (x1, y1, z1); what the line ends in does not count */
function crosses({ points, low, high }, x0, y0, z0, x1, y1, z1) {
  if (y1 > low && y1 < high && holds(points, x1, z1)) return false
  const dx = x1 - x0, dz = z1 - z0
  let from = Infinity, to = -Infinity
  const meets = t => { from = min(from, t); to = max(to, t) }
  if (holds(points, x0, z0)) meets(0)
  if (holds(points, x1, z1)) meets(1)
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length], ex = bx - ax, ez = bz - az, across = dx * ez - dz * ex
    if (abs(across) < 1e-9) return
    const t = ((ax - x0) * ez - (az - z0) * ex) / across, u = ((ax - x0) * dz - (az - z0) * dx) / across
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) meets(t)
  })
  if (from > to) return false
  const ya = y0 + (y1 - y0) * from, yb = y0 + (y1 - y0) * to
  return max(ya, yb) > low && min(ya, yb) < high
}

const STAYS_OUT = 0.5, FADES = 5, ROUND_HER = 1.2, ALONG = [-1, -0.6, -0.2, 0.2, 0.6, 1]
/** Whatever stands between the camera and the boat is left out of the picture, whole, until it no longer does. */
export function createSight() {
  const out = new Map(), aims = []
  return {
    update(dt, eye, here, heading, { length, broad, high }) {
      const c = Math.cos(heading), s = Math.sin(heading), y0 = eye.y + level.value, reach = hypot(eye.x, eye.z)
      aims.length = 0
      for (const share of ALONG) for (const side of [-1, 0, 1]) for (const up of [0.1, 0.6 * high]) {
        const a = share * (length / 2 + ROUND_HER), b = side * (broad + ROUND_HER)
        aims.push([a * c + b * s, up + level.value, -a * s + b * c])
      }
      standing.forEach((one, k) => {
        if (one.fallen) return
        const x = nearest(one.x - here.x), z = nearest(one.z - here.y), t = min(max((x * eye.x + z * eye.z) / (reach * reach || 1), 0), 1)
        if (hypot(x - t * eye.x, z - t * eye.z) > one.round + length / 2 + 3) return
        const ox = one.x - x, oz = one.z - z
        if (aims.some(([ax, ay, az]) => crosses(one, eye.x + ox, y0, eye.z + oz, ax + ox, ay, az + oz))) out.set(k + 1, { share: out.get(k + 1)?.share ?? 0, waits: STAYS_OUT })
      })
      const { data } = gone.image
      for (const [id, one] of out) {
        one.waits -= dt
        one.share = min(max(one.share + sign(one.waits) * FADES * dt, 0), 1)
        const share = Math.round(255 * one.share)
        if (data[id] !== share) { data[id] = share; gone.needsUpdate = true }
        if (!one.share && one.waits < 0) out.delete(id)
      }
    },
    set shown(on) { sight.uSeenThrough.value = on ? 1 : 0 },
  }
}
