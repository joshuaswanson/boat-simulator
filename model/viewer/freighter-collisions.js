const SLOP = 0.015, GRIP = 0.28, FACE_FIRST = 0.03
const clamp = (v, low, high) => v < low ? low : v > high ? high : v

const apart = new Float64Array(3), facing = new Float64Array(9), steep = new Float64Array(9), alongA = new Float64Array(3), alongB = new Float64Array(3), normal = new Float64Array(3)
let polygon = new Float64Array(48), clipped = new Float64Array(48)

function edgeContact(a, b, i, j, depth, meet) {
  const pa = [a.p[0], a.p[1], a.p[2]], pb = [b.p[0], b.p[1], b.p[2]], [nx, ny, nz] = normal
  for (let k = 0; k < 3; k++) {
    if (k !== i) { const s = a.r[k] * nx + a.r[3 + k] * ny + a.r[6 + k] * nz > 0 ? -a.half[k] : a.half[k]; for (let m = 0; m < 3; m++) pa[m] += a.r[3 * m + k] * s }
    if (k !== j) { const s = b.r[k] * nx + b.r[3 + k] * ny + b.r[6 + k] * nz > 0 ? b.half[k] : -b.half[k]; for (let m = 0; m < 3; m++) pb[m] += b.r[3 * m + k] * s }
  }
  let mixed = 0, da = 0, db = 0
  for (let m = 0; m < 3; m++) {
    const u = a.r[3 * m + i], v = b.r[3 * m + j], gap = pb[m] - pa[m]
    mixed += u * v
    da += u * gap
    db += v * gap
  }
  const square = 1 - mixed * mixed, s = clamp((da - mixed * db) / square, -a.half[i], a.half[i]), t = clamp((mixed * da - db) / square, -b.half[j], b.half[j])
  const at = m => (pa[m] + a.r[3 * m + i] * s + pb[m] + b.r[3 * m + j] * t) / 2
  meet(a, b, at(0), at(1), at(2), nx, ny, nz, depth)
}

function clipTo(count, nx, ny, nz, limit) {
  let kept = 0
  for (let i = 0; i < count; i++) {
    const p = 3 * i, q = 3 * ((i + 1) % count), here = polygon[p] * nx + polygon[p + 1] * ny + polygon[p + 2] * nz - limit, next = polygon[q] * nx + polygon[q + 1] * ny + polygon[q + 2] * nz - limit
    if (here <= 0) { for (let m = 0; m < 3; m++) clipped[3 * kept + m] = polygon[p + m]; kept++ }
    if (here < 0 !== next < 0 && here !== next) {
      const f = here / (here - next)
      if (f > 0 && f < 1) { for (let m = 0; m < 3; m++) clipped[3 * kept + m] = polygon[p + m] + (polygon[q + m] - polygon[p + m]) * f; kept++ }
    }
  }
  [polygon, clipped] = [clipped, polygon]
  return kept
}

function faceContacts(a, b, onA, axis, meet) {
  const [plate, other] = onA ? [a, b] : [b, a], out = onA ? -1 : 1, nx = normal[0] * out, ny = normal[1] * out, nz = normal[2] * out
  let face = 0, most = 0
  for (let k = 0; k < 3; k++) {
    const d = other.r[k] * nx + other.r[3 + k] * ny + other.r[6 + k] * nz
    if (Math.abs(d) > Math.abs(most)) { most = d; face = k }
  }
  const toward = most > 0 ? -1 : 1, u = (face + 1) % 3, v = (face + 2) % 3
  for (let i = 0; i < 4; i++) {
    const su = i === 0 || i === 3 ? 1 : -1, sv = i < 2 ? 1 : -1
    for (let m = 0; m < 3; m++) polygon[3 * i + m] = other.p[m] - plate.p[m] + other.r[3 * m + face] * toward * other.half[face] + other.r[3 * m + u] * su * other.half[u] + other.r[3 * m + v] * sv * other.half[v]
  }
  let count = 4
  for (let k = 0; k < 3 && count; k++) if (k !== axis) {
    const x = plate.r[k], y = plate.r[3 + k], z = plate.r[6 + k]
    count = clipTo(count, x, y, z, plate.half[k])
    if (count) count = clipTo(count, -x, -y, -z, plate.half[k])
  }
  for (let i = 0; i < count; i++) {
    const x = polygon[3 * i], y = polygon[3 * i + 1], z = polygon[3 * i + 2], depth = plate.half[axis] - (x * nx + y * ny + z * nz)
    if (depth > 0) meet(a, b, x + plate.p[0], y + plate.p[1], z + plate.p[2], normal[0], normal[1], normal[2], depth)
  }
}

export function meeting(a, b, meet) {
  for (let m = 0; m < 3; m++) apart[m] = a.p[m] - b.p[m]
  const reach = a.radius + b.radius
  if (apart[0] ** 2 + apart[1] ** 2 + apart[2] ** 2 > reach * reach) return
  let least = Infinity, kind = 0, axis = 0, second = 0, sign = 1
  for (let i = 0; i < 3; i++) {
    alongA[i] = apart[0] * a.r[i] + apart[1] * a.r[3 + i] + apart[2] * a.r[6 + i]
    let room = a.half[i] - Math.abs(alongA[i])
    for (let j = 0; j < 3; j++) {
      facing[3 * i + j] = a.r[i] * b.r[j] + a.r[3 + i] * b.r[3 + j] + a.r[6 + i] * b.r[6 + j]
      steep[3 * i + j] = Math.abs(facing[3 * i + j])
      room += b.half[j] * steep[3 * i + j]
    }
    if (room <= 0) return
    if (room < least) { least = room; kind = 0; axis = i; sign = alongA[i] < 0 ? -1 : 1 }
  }
  for (let j = 0; j < 3; j++) {
    alongB[j] = apart[0] * b.r[j] + apart[1] * b.r[3 + j] + apart[2] * b.r[6 + j]
    const room = b.half[j] + a.half[0] * steep[j] + a.half[1] * steep[3 + j] + a.half[2] * steep[6 + j] - Math.abs(alongB[j])
    if (room <= 0) return
    if (room < least - 1e-4) { least = room; kind = 1; axis = j; sign = alongB[j] < 0 ? -1 : 1 }
  }
  let edge = least - FACE_FIRST
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const square = 1 - steep[3 * i + j] ** 2
    if (square < 1e-3) continue
    const length = Math.sqrt(square), i1 = (i + 1) % 3, i2 = (i + 2) % 3, j1 = (j + 1) % 3, j2 = (j + 2) % 3
    const off = alongA[i2] * facing[3 * i1 + j] - alongA[i1] * facing[3 * i2 + j]
    const room = (a.half[i1] * steep[3 * i2 + j] + a.half[i2] * steep[3 * i1 + j] + b.half[j1] * steep[3 * i + j2] + b.half[j2] * steep[3 * i + j1] - Math.abs(off)) / length
    if (room <= 0) return
    if (room < edge) { edge = least = room; kind = 2; axis = i; second = j; sign = off < 0 ? -1 : 1 }
  }
  if (kind === 2) {
    const i = axis, j = second, length = Math.sqrt(1 - steep[3 * i + j] ** 2) * sign
    normal[0] = (a.r[3 + i] * b.r[6 + j] - a.r[6 + i] * b.r[3 + j]) / length
    normal[1] = (a.r[6 + i] * b.r[j] - a.r[i] * b.r[6 + j]) / length
    normal[2] = (a.r[i] * b.r[3 + j] - a.r[3 + i] * b.r[j]) / length
    return edgeContact(a, b, i, j, least, meet)
  }
  const { r } = kind ? b : a
  for (let m = 0; m < 3; m++) normal[m] = r[3 * m + axis] * sign
  faceContacts(a, b, !kind, axis, meet)
}

const still = { v: new Float64Array(3), w: new Float64Array(3) }
export function fixture(half, x, y, z) {
  return { fixed: true, half, radius: Math.hypot(...half), p: Float64Array.of(x, y, z), r: Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), ...still }
}

const along = ({ a, b, ax, ay, az, bx, by, bz }, x, y, z) =>
  (a.v[0] + a.w[1] * az - a.w[2] * ay - b.v[0] - b.w[1] * bz + b.w[2] * by) * x
  + (a.v[1] + a.w[2] * ax - a.w[0] * az - b.v[1] - b.w[2] * bx + b.w[0] * bz) * y
  + (a.v[2] + a.w[0] * ay - a.w[1] * ax - b.v[2] - b.w[0] * by + b.w[1] * bx) * z

function shove({ a, b, ax, ay, az, bx, by, bz }, x, y, z, size) {
  if (!a.fixed) a.push(x * size, y * size, z * size, ax, ay, az)
  if (!b.fixed) b.push(-x * size, -y * size, -z * size, bx, by, bz)
}

export class Contacts {
  constructor() {
    Object.assign(this, { all: [], used: 0, hardest: 0 })
    this.meet = this.meet.bind(this)
  }

  clear() { this.used = 0 }
  between(a, b) { meeting(a, b, this.meet) }

  meet(a, b, x, y, z, nx, ny, nz, depth) {
    const c = this.all[this.used++] ??= {}
    Object.assign(c, { a, b, nx, ny, nz, depth, ax: x - a.p[0], ay: y - a.p[1], az: z - a.p[2], bx: x - b.p[0], by: y - b.p[1], bz: z - b.p[2], pushed: 0, rubbed1: 0, rubbed2: 0 })
    const flat = Math.abs(ny) > 0.7, tx = flat ? 1 - nx * nx : -nz, ty = flat ? -nx * ny : 0, tz = flat ? -nx * nz : nx, size = Math.hypot(tx, ty, tz)
    c.tx = tx / size; c.ty = ty / size; c.tz = tz / size
    c.ux = ny * c.tz - nz * c.ty; c.uy = nz * c.tx - nx * c.tz; c.uz = nx * c.ty - ny * c.tx
    const weigh = (X, Y, Z) => 1 / ((a.fixed ? 0 : a.easeOf(X, Y, Z, c.ax, c.ay, c.az)) + (b.fixed ? 0 : b.easeOf(X, Y, Z, c.bx, c.by, c.bz)))
    c.weigh = weigh(nx, ny, nz)
    c.weigh1 = weigh(c.tx, c.ty, c.tz)
    c.weigh2 = weigh(c.ux, c.uy, c.uz)
    const closing = along(c, nx, ny, nz)
    c.bounce = closing < -1.5 ? -0.12 * closing : 0
    if (closing < -4) this.hardest = Math.max(this.hardest, -closing)
  }

  settle(rounds) {
    for (let round = 0; round < rounds; round++) for (let i = 0; i < this.used; i++) {
      const c = this.all[round & 1 ? this.used - 1 - i : i], { nx, ny, nz, tx, ty, tz, ux, uy, uz } = c
      const pushed = Math.max(c.pushed + (c.bounce - along(c, nx, ny, nz)) * c.weigh, 0)
      shove(c, nx, ny, nz, pushed - c.pushed)
      c.pushed = pushed
      const most = GRIP * pushed, one = clamp(c.rubbed1 - along(c, tx, ty, tz) * c.weigh1, -most, most)
      shove(c, tx, ty, tz, one - c.rubbed1)
      c.rubbed1 = one
      const two = clamp(c.rubbed2 - along(c, ux, uy, uz) * c.weigh2, -most, most)
      shove(c, ux, uy, uz, two - c.rubbed2)
      c.rubbed2 = two
    }
  }

  separate(rounds, share) {
    for (let i = 0; i < this.used; i++) for (const box of [this.all[i].a, this.all[i].b]) if (!box.fixed) { box.shift.fill(0); box.twist.fill(0) }
    for (let round = 0; round < rounds; round++) for (let i = 0; i < this.used; i++) {
      const c = this.all[round & 1 ? this.used - 1 - i : i], { a, b, nx, ny, nz } = c, moved = eased(a, c.ax, c.ay, c.az, nx, ny, nz) - eased(b, c.bx, c.by, c.bz, nx, ny, nz), left = c.depth - SLOP - moved
      if (left <= 0) continue
      const size = share * left * c.weigh
      if (!a.fixed) a.ease(nx * size, ny * size, nz * size, c.ax, c.ay, c.az)
      if (!b.fixed) b.ease(-nx * size, -ny * size, -nz * size, c.bx, c.by, c.bz)
    }
    for (let i = 0; i < this.used; i++) for (const box of [this.all[i].a, this.all[i].b]) if (!box.fixed) box.shifted()
  }
}

function eased(box, x, y, z, nx, ny, nz) {
  if (box.fixed) return 0
  const { shift, twist } = box
  return (shift[0] + twist[1] * z - twist[2] * y) * nx + (shift[1] + twist[2] * x - twist[0] * z) * ny + (shift[2] + twist[0] * y - twist[1] * x) * nz
}
