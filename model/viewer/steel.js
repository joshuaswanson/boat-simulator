import * as THREE from 'three'

const A = new THREE.Vector3(), ALONG = new THREE.Vector3(), SIDE = new THREE.Vector3(), OVER = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, 0, 0)
export const PAINT = 0, GLASS = 1, NET = 2, GRATING = 3, DECK = 4, METAL = 5, LAGGING = 6, RUBBER = 7, CLAD = 8, HELIDECK = 9, LIT = 10, HAZARD = 11, TIMBER = 12, CANVAS = 13, PIPE = 14, GELCOAT = 15, CANOPY = 16, AIRFRAME = 17, FLIGHT = 18, HULL = 19
const BROAD = 2.5, STEPS_PER_METRE = 200
const RAIL = 0xd8a414, SLIGHT = 0.045
const shades = new Map()
const shade = hex => {
  if (!shades.has(hex)) shades.set(hex, [hex >> 16 & 255, hex >> 8 & 255, hex & 255])
  return shades.get(hex)
}
export const at = (x, y, z) => new THREE.Vector3(x, y, z)
export const chance = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

class Growing {
  constructor(Kind, width) { Object.assign(this, { Kind, width, array: new Kind(1024 * width), length: 0 }) }

  push(...values) {
    if (this.length + values.length > this.array.length) {
      const larger = new this.Kind(this.array.length * 2)
      larger.set(this.array)
      this.array = larger
    }
    for (const v of values) this.array[this.length++] = v
  }

  attribute(normalized = false) { return new THREE.BufferAttribute(this.array.slice(0, this.length), this.width, normalized) }
}

function joined(a, b) {
  const all = new Uint32Array(a.length + b.length)
  all.set(a.array.subarray(0, a.length))
  all.set(b.array.subarray(0, b.length), a.length)
  return new THREE.BufferAttribute(all, 1)
}

export class Steel {
  constructor(seed = 1) {
    Object.assign(this, { seed, finish: PAINT, wear: 0.5, count: 0 })
    Object.assign(this, { position: new Growing(Float32Array, 3), normal: new Growing(Int8Array, 4), paint: new Growing(Uint8Array, 4), trait: new Growing(Uint8Array, 4), skin: new Growing(Int16Array, 4), index: new Growing(Uint32Array, 1), slightIndex: new Growing(Uint32Array, 1) })
  }

  use(finish = PAINT, wear = 0.5) {
    this.finish = finish
    this.wear = wear
    return this
  }

  start(broad) {
    this.seed = (this.seed * 1.618 + 0.731) % 97
    this.traits = [255 * chance(this.seed), 255 * this.wear, broad ? 255 : 0, 255 * chance(this.seed + 31)]
  }

  corner(p, n, [r, g, b], kind, u, v, long, tall) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x * 127, n.y * 127, n.z * 127, 0)
    this.paint.push(r, g, b, kind)
    this.trait.push(...this.traits)
    this.skin.push(u * STEPS_PER_METRE, v * STEPS_PER_METRE, long * STEPS_PER_METRE, tall * STEPS_PER_METRE)
    return this.count++
  }

  face(a, b, c, d, hex, kind = this.finish) {
    const n = b.clone().sub(a).cross(A.copy(d).sub(a)).normalize(), color = shade(hex), long = a.distanceTo(b), wide = a.distanceTo(d)
    const climbs = Math.abs(b.y - a.y) / long > Math.abs(d.y - a.y) / wide, rise = climbs ? b.y - a.y : d.y - a.y, first = this.count
    this.start(Math.min(long, wide) > BROAD)
    for (const [p, s, t] of [[a, 0, 0], [b, 1, 0], [c, 1, 1], [d, 0, 1]]) {
      const [u, v, over, up] = climbs ? [t * wide, s * long, wide, long] : [s * long, t * wide, long, wide]
      this.corner(p, n, color, kind, u, rise < 0 ? up - v : v, over, up)
    }
    this.indexFor(Math.min(long, wide) / 2).push(first, first + 1, first + 2, first, first + 2, first + 3)
  }

  indexFor(thickness) { return thickness < SLIGHT ? this.slightIndex : this.index }

  frame(a, b) {
    ALONG.copy(b).sub(a).normalize()
    SIDE.crossVectors(Math.abs(ALONG.y) > 0.98 ? AHEAD : UP, ALONG).normalize()
    OVER.crossVectors(ALONG, SIDE)
  }

  beam(a, b, wide, tall, hex, { capped = false, kind } = {}) {
    this.frame(a, b)
    const side = SIDE.clone().multiplyScalar(wide / 2), over = OVER.clone().multiplyScalar(tall / 2)
    const ring = p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => p.clone().addScaledVector(side, s).addScaledVector(over, o))
    const near = ring(a), far = ring(b)
    for (let i = 0; i < 4; i++) this.face(near[i], near[(i + 1) % 4], far[(i + 1) % 4], far[i], hex, kind)
    if (!capped) return
    this.face(near[3], near[2], near[1], near[0], hex, kind)
    this.face(...far, hex, kind)
  }

  girder(a, b, wide, tall, hex) {
    this.frame(a, b)
    const over = OVER.clone().multiplyScalar(tall / 2 - 0.03), shift = (p, s) => p.clone().addScaledVector(over, s)
    this.beam(a, b, 0.05, tall - 0.06, hex)
    for (const s of [-1, 1]) this.beam(shift(a, s), shift(b, s), wide, 0.06, hex, { capped: true })
  }

  box(x, y, z, long, tall, wide, hex, kind) { this.beam(at(x - long / 2, y, z), at(x + long / 2, y, z), wide, tall, hex, { capped: true, kind }) }

  block(from, to, hex, kind) { this.box((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2, to[0] - from[0], to[1] - from[1], to[2] - from[2], hex, kind) }

  rings(rings, hex, kind = this.finish) {
    const color = shade(hex), sides = rings[0].spots.length - 1, first = this.count, climbs = Math.abs(rings.at(-1).centre.y - rings[0].centre.y) > 0.5 * rings.at(-1).along
    const long = rings.at(-1).along, falling = rings.at(-1).centre.y < rings[0].centre.y, radius = Math.max(...rings.map(r => r.radius))
    this.start(radius > 1 && long > BROAD)
    for (const { spots, along, radius } of rings) spots.forEach(({ p, n }, i) => {
      const around = 2 * Math.PI * radius * i / sides, up = falling ? long - along : along
      this.corner(p, n, color, kind, climbs ? around : along, climbs ? up : around, climbs ? 0 : long, climbs ? long : 0)
    })
    const index = this.indexFor(radius)
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) {
      const p = first + k * (sides + 1) + i, q = p + 1, s = p + sides + 1
      index.push(p, q, s + 1, p, s + 1, s)
    }
  }

  disc({ centre, spots, radius }, n, hex, flip, kind = this.finish) {
    const color = shade(hex), first = this.count, sides = spots.length - 1
    this.start(false)
    this.corner(centre, n, color, kind, radius, radius, 0, 0)
    spots.forEach(({ p }, i) => this.corner(p, n, color, kind, radius * (1 + Math.cos(2 * Math.PI * i / sides)), radius * (1 + Math.sin(2 * Math.PI * i / sides)), 0, 0))
    const index = this.indexFor(radius)
    for (let i = 1; i <= sides; i++) index.push(first, first + (flip ? i + 1 : i), first + (flip ? i : i + 1))
  }

  pipe(a, b, radius, hex, { sides = 8, end = radius, capped = false, kind, tip = hex } = {}) {
    this.frame(a, b)
    const side = SIDE.clone(), over = OVER.clone(), along = ALONG.clone(), long = a.distanceTo(b), lean = (radius - end) / long
    const rim = (centre, r, reach) => ({ centre, along: reach, radius: r, spots: Array.from({ length: sides + 1 }, (_, i) => {
      const angle = 2 * Math.PI * i / sides, out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(over, Math.sin(angle))
      return { p: centre.clone().addScaledVector(out, r), n: out.addScaledVector(along, lean).normalize() }
    }) })
    const near = rim(a, radius, 0), far = rim(b, end, long)
    this.rings([near, far], hex, kind)
    if (!capped) return
    this.disc(near, along.clone().negate(), tip, true, kind)
    this.disc(far, along, tip, false, kind)
  }

  run(points, radius, hex, { sides = 8, bend = radius * 3, kind } = {}) {
    const path = [points[0]]
    for (let i = 1; i < points.length - 1; i++) {
      const p = points[i], back = points[i - 1].clone().sub(p), on = points[i + 1].clone().sub(p), cut = Math.min(bend, back.length() * 0.45, on.length() * 0.45)
      const from = p.clone().addScaledVector(back.normalize(), cut), to = p.clone().addScaledVector(on.normalize(), cut)
      for (const t of [0, 0.25, 0.5, 0.75, 1]) path.push(from.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(to, t * t))
    }
    path.push(points.at(-1))
    this.tube(path, radius, hex, { sides, kind })
  }

  tube(path, radius, hex, { sides = 8, kind } = {}) {
    let side, along = 0
    this.rings(path.map((centre, k) => {
      const ahead = (path[k + 1] ?? centre).clone().sub(path[k - 1] ?? centre).normalize()
      if (!side) side = at(0, 1, 0).cross(Math.abs(ahead.y) > 0.98 ? AHEAD : ahead).normalize()
      side.addScaledVector(ahead, -side.dot(ahead)).normalize()
      const over = ahead.clone().cross(side)
      if (k) along += centre.distanceTo(path[k - 1])
      return { centre, along, radius, spots: Array.from({ length: sides + 1 }, (_, i) => {
        const angle = 2 * Math.PI * i / sides, n = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(over, Math.sin(angle))
        return { p: centre.clone().addScaledVector(n, radius), n }
      }) }
    }), hex, kind)
  }

  hoop(centre, axis, radius, thick, hex, { segments = 16, sides = 6, from = 0, sweep = 2 * Math.PI, kind } = {}) {
    this.frame(centre, centre.clone().add(axis))
    const side = SIDE.clone(), over = OVER.clone()
    this.tube(Array.from({ length: segments + 1 }, (_, i) => {
      const a = from + sweep * i / segments
      return centre.clone().addScaledVector(side, radius * Math.cos(a)).addScaledVector(over, radius * Math.sin(a))
    }), thick, hex, { sides, kind })
  }

  slack(a, b, sag, radius, hex, { segments = 8, sides = 5, kind } = {}) {
    this.tube(Array.from({ length: segments + 1 }, (_, i) => {
      const t = i / segments, p = a.clone().lerp(b, t)
      p.y -= 4 * sag * t * (1 - t)
      return p
    }), radius, hex, { sides, kind })
  }

  ball(centre, radius, hex, { squash = 1, rows = 10, sides = 16, kind } = {}) {
    this.rings(Array.from({ length: rows + 1 }, (_, i) => {
      const a = Math.PI * i / rows
      return { centre: at(centre.x, centre.y + radius * squash * Math.cos(a), centre.z), along: a * radius, radius: radius * Math.max(Math.sin(a), 0.05), spots: Array.from({ length: sides + 1 }, (_, j) => {
        const b = 2 * Math.PI * j / sides, n = at(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b))
        return { p: at(n.x * radius, n.y * radius * squash, n.z * radius).add(centre), n }
      }) }
    }), hex, kind)
  }

  bolts(centre, axis, radius, size, count, hex) {
    this.frame(centre, centre.clone().add(axis))
    const side = SIDE.clone(), over = OVER.clone(), out = axis.clone().multiplyScalar(size * 1.1)
    for (let i = 0; i < count; i++) {
      const a = 2 * Math.PI * i / count, p = centre.clone().addScaledVector(side, radius * Math.cos(a)).addScaledVector(over, radius * Math.sin(a))
      this.pipe(p, p.clone().add(out), size * 0.6, hex, { sides: 6, capped: true })
    }
  }

  flange(centre, axis, radius, hex) {
    const thick = Math.max(radius * 0.22, 0.025)
    for (const s of [-1, 1]) {
      const from = centre.clone().addScaledVector(axis, s * 0.006), to = centre.clone().addScaledVector(axis, s * thick)
      this.pipe(from, to, radius * 1.65, hex, { sides: 16, capped: true })
      this.bolts(to, axis.clone().multiplyScalar(s), radius * 1.36, Math.max(radius * 0.17, 0.018), 8, 0x8d8f8c)
    }
  }

  wheel(centre, axis, radius, hex) {
    this.hoop(centre, axis, radius, radius * 0.09, hex, { segments: 14, sides: 5 })
    this.frame(centre, centre.clone().add(axis))
    const side = SIDE.clone(), over = OVER.clone()
    for (const a of [0, 1.047, 2.094]) {
      const d = side.clone().multiplyScalar(radius * Math.cos(a)).addScaledVector(over, radius * Math.sin(a))
      this.beam(centre.clone().sub(d), centre.clone().add(d), radius * 0.1, radius * 0.1, hex)
    }
  }

  valve(centre, axis, radius, hex, wheelHex = 0xa81f16, stem = UP) {
    const reach = radius * 2.1
    this.pipe(centre.clone().addScaledVector(axis, -reach), centre.clone().addScaledVector(axis, reach), radius * 1.28, hex, { sides: 12 })
    this.ball(centre, radius * 1.7, hex, { rows: 6, sides: 12 })
    for (const s of [-1, 1]) this.flange(centre.clone().addScaledVector(axis, s * reach), axis, radius, hex)
    const neck = centre.clone().addScaledVector(stem, radius * 2.6), top = centre.clone().addScaledVector(stem, radius * 4.6)
    this.pipe(centre, neck, radius * 0.8, hex, { sides: 10, capped: true })
    this.pipe(neck, top, radius * 0.2, 0xb9bcb8, { sides: 6, kind: METAL })
    this.wheel(top, stem, radius * 2, wheelHex)
  }

  handrail(points, hex = RAIL, closed = false) {
    const path = closed ? [...points, points[0]] : points
    path.slice(1).forEach((b, i) => {
      const a = path[i], posts = Math.max(1, Math.round(a.distanceTo(b) / 1.6))
      for (const [y, thick] of [[1.1, 0.026], [0.75, 0.018], [0.4, 0.018]]) this.pipe(at(a.x, a.y + y, a.z), at(b.x, b.y + y, b.z), thick, hex, { sides: 5 })
      this.beam(at(a.x, a.y + 0.08, a.z), at(b.x, b.y + 0.08, b.z), 0.012, 0.15, hex)
      for (let k = 0; k <= posts; k++) {
        const p = a.clone().lerp(b, k / posts)
        this.pipe(p, at(p.x, p.y + 1.1, p.z), 0.025, hex, { sides: 5 })
        this.box(p.x, p.y + 0.02, p.z, 0.13, 0.03, 0.13, hex)
      }
    })
  }

  stairs(a, b, wide, hex = 0x8f969a) {
    const side = at(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(wide / 2), steps = Math.round((b.y - a.y) / 0.22)
    for (const s of [-1, 1]) {
      const p = a.clone().addScaledVector(side, s), q = b.clone().addScaledVector(side, s)
      this.beam(p, q, 0.04, 0.26, hex)
      for (const y of [0.55, 1]) this.pipe(at(p.x, p.y + y, p.z), at(q.x, q.y + y, q.z), 0.025, RAIL, { sides: 5 })
      for (let k = 0; k <= 5; k++) {
        const m = p.clone().lerp(q, k / 5)
        this.pipe(m, at(m.x, m.y + 1, m.z), 0.022, RAIL, { sides: 5 })
      }
    }
    const tread = b.clone().sub(a).setY(0).normalize().multiplyScalar(0.13)
    for (let k = 1; k < steps; k++) {
      const p = a.clone().lerp(b, k / steps), spots = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => p.clone().addScaledVector(side, s).addScaledVector(tread, t))
      this.face(spots[3], spots[2], spots[1], spots[0], hex, GRATING)
      this.beam(p.clone().sub(side).add(tread), p.clone().add(side).add(tread), 0.03, 0.04, RAIL)
    }
  }

  ladder(foot, top, out) {
    const across = at(-out.z, 0, out.x).multiplyScalar(0.22), hex = RAIL
    for (const s of [-1, 1]) this.beam(foot.clone().addScaledVector(across, s), top.clone().addScaledVector(across, s), 0.06, 0.02, hex)
    for (let y = foot.y + 0.3; y < top.y; y += 0.3) {
      const p = foot.clone().lerp(top, (y - foot.y) / (top.y - foot.y))
      this.pipe(p.clone().sub(across), p.clone().add(across), 0.014, hex, { sides: 5 })
    }
    if (top.y - foot.y < 3) return
    const hoops = []
    for (let y = foot.y + 2.4; y < top.y; y += 0.9) {
      const p = foot.clone().lerp(top, (y - foot.y) / (top.y - foot.y)), hoop = [0, 1, 2, 3, 4, 5, 6].map(k => p.clone().addScaledVector(across, 1.6 * Math.cos(Math.PI * k / 6)).addScaledVector(out, 0.72 * Math.sin(Math.PI * k / 6)))
      hoop.slice(1).forEach((q, i) => this.beam(hoop[i], q, 0.05, 0.012, hex))
      hoops.push(hoop)
    }
    for (const k of [1, 2, 3, 4, 5]) this.beam(hoops[0][k], hoops.at(-1)[k], 0.035, 0.012, hex)
  }

  lattice(a, b, wide, narrow, bays, hex, { chord = 0.3, brace = 0.16, deep = 1, colourAt = () => hex, crossed = false, round = false } = {}) {
    this.frame(a, b)
    const side = SIDE.clone(), over = OVER.clone(), ring = f => {
      const r = (wide + (narrow - wide) * f) / 2, p = a.clone().lerp(b, f)
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => p.clone().addScaledVector(side, s * r).addScaledVector(over, o * r * deep))
    }
    const bar = (p, q, thick, paint) => round ? this.pipe(p, q, thick / 2, paint, { sides: 6 }) : this.beam(p, q, thick, thick, paint)
    for (let k = 0; k < bays; k++) {
      const low = ring(k / bays), high = ring((k + 1) / bays), paint = colourAt(k / bays)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        bar(low[i], high[i], chord, paint)
        bar(high[i], high[j], brace, paint)
        bar(...((k + i) % 2 || crossed ? [low[i], high[j]] : [low[j], high[i]]), brace, paint)
        if (crossed) bar(low[j], high[i], brace, paint)
      }
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', this.position.attribute())
    geometry.setAttribute('normal', this.normal.attribute(true))
    geometry.setAttribute('paint', this.paint.attribute())
    geometry.setAttribute('trait', this.trait.attribute(true))
    geometry.setAttribute('skin', this.skin.attribute())
    geometry.userData.bulk = this.index.length
    geometry.setIndex(joined(this.index, this.slightIndex))
    return geometry
  }
}

const CELL = 22, TIER = 14
export class Fittings {
  constructor() { this.cells = new Map() }

  near(x, y, z) {
    const key = [Math.round(x / CELL), Math.round(y / TIER), Math.round(z / CELL)].join()
    if (!this.cells.has(key)) this.cells.set(key, new Steel(this.cells.size * 3.7 + 2))
    return this.cells.get(key).use()
  }

  geometries() { return [...this.cells.values()].map(s => s.geometry()) }
}
