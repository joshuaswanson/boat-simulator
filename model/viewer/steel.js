import * as THREE from 'three'

const A = new THREE.Vector3(), B = new THREE.Vector3(), ALONG = new THREE.Vector3(), SIDE = new THREE.Vector3(), OVER = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(1, 0, 0)
export const PAINT = 0, GLASS = 1, NET = 2
const linear = new Map()
const shade = hex => {
  if (!linear.has(hex)) linear.set(hex, new THREE.Color(hex).toArray())
  return linear.get(hex)
}
export const at = (x, y, z) => new THREE.Vector3(x, y, z)

export class Steel {
  constructor() { Object.assign(this, { position: [], normal: [], color: [], kind: [] }) }

  corner(p, n, color, kind) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.color.push(...color)
    this.kind.push(kind)
  }

  face(a, b, c, d, hex, kind = PAINT) {
    const n = b.clone().sub(a).cross(A.copy(d).sub(a)).normalize(), color = shade(hex)
    for (const p of [a, b, c, a, c, d]) this.corner(p, n, color, kind)
  }

  frame(a, b) {
    ALONG.copy(b).sub(a).normalize()
    SIDE.crossVectors(Math.abs(ALONG.y) > 0.98 ? AHEAD : UP, ALONG).normalize()
    OVER.crossVectors(ALONG, SIDE)
  }

  beam(a, b, wide, tall, hex, { capped = false, kind = PAINT } = {}) {
    this.frame(a, b)
    const side = SIDE.clone().multiplyScalar(wide / 2), over = OVER.clone().multiplyScalar(tall / 2)
    const ring = p => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => p.clone().addScaledVector(side, s).addScaledVector(over, o))
    const near = ring(a), far = ring(b)
    for (let i = 0; i < 4; i++) this.face(near[i], near[(i + 1) % 4], far[(i + 1) % 4], far[i], hex, kind)
    if (!capped) return
    this.face(near[3], near[2], near[1], near[0], hex, kind)
    this.face(...far, hex, kind)
  }

  box(x, y, z, long, tall, wide, hex, kind = PAINT) { this.beam(at(x - long / 2, y, z), at(x + long / 2, y, z), wide, tall, hex, { capped: true, kind }) }

  block(from, to, hex, kind) { this.box((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2, to[0] - from[0], to[1] - from[1], to[2] - from[2], hex, kind) }

  pipe(a, b, radius, hex, { sides = 8, end = radius, capped = false } = {}) {
    this.frame(a, b)
    const side = SIDE.clone(), over = OVER.clone(), along = ALONG.clone(), color = shade(hex), lean = (radius - end) / a.distanceTo(b)
    const rim = (p, r, i) => {
      const angle = 2 * Math.PI * i / sides, out = side.clone().multiplyScalar(Math.cos(angle)).addScaledVector(over, Math.sin(angle))
      return { p: p.clone().addScaledVector(out, r), n: out.addScaledVector(along, lean).normalize() }
    }
    for (let i = 0; i < sides; i++) {
      const [p, q, r, s] = [rim(a, radius, i), rim(a, radius, i + 1), rim(b, end, i + 1), rim(b, end, i)]
      for (const v of [p, q, r, p, r, s]) this.corner(v.p, v.n, color, PAINT)
      if (!capped) continue
      const back = along.clone().negate()
      for (const [v, n] of [[a, back], [q.p, back], [p.p, back], [b, along], [s.p, along], [r.p, along]]) this.corner(v, n, color, PAINT)
    }
  }

  run(points, radius, hex, options) { points.slice(1).forEach((p, i) => this.pipe(points[i], p, radius, hex, options)) }

  ball(centre, radius, hex, { squash = 1, rows = 10, sides = 16 } = {}) {
    const color = shade(hex), spot = (i, j) => {
      const a = Math.PI * i / rows, b = 2 * Math.PI * j / sides, n = at(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b))
      return { p: at(n.x * radius, n.y * radius * squash, n.z * radius).add(centre), n }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
      const [p, q, r, s] = [spot(i, j), spot(i, j + 1), spot(i + 1, j + 1), spot(i + 1, j)]
      for (const v of [p, q, r, p, r, s]) this.corner(v.p, v.n, color, PAINT)
    }
  }

  handrail(points, hex = 0xd8a414, closed = false) {
    const path = closed ? [...points, points[0]] : points
    path.slice(1).forEach((b, i) => {
      const a = path[i], posts = Math.max(1, Math.round(a.distanceTo(b) / 1.8))
      for (const [y, thick] of [[1.1, 0.055], [0.75, 0.04], [0.4, 0.04]]) this.beam(at(a.x, a.y + y, a.z), at(b.x, b.y + y, b.z), thick, thick, hex)
      this.beam(at(a.x, a.y + 0.08, a.z), at(b.x, b.y + 0.08, b.z), 0.02, 0.15, hex)
      for (let k = 0; k <= posts; k++) {
        const p = a.clone().lerp(b, k / posts)
        this.beam(p, at(p.x, p.y + 1.1, p.z), 0.05, 0.05, hex)
      }
    })
  }

  stairs(a, b, wide, hex = 0x8f969a) {
    this.frame(a, b)
    const side = at(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(wide / 2), steps = Math.round((b.y - a.y) / 0.24)
    for (const s of [-1, 1]) {
      const p = a.clone().addScaledVector(side, s), q = b.clone().addScaledVector(side, s)
      this.beam(p, q, 0.06, 0.26, hex)
      this.beam(at(p.x, p.y + 1, p.z), at(q.x, q.y + 1, q.z), 0.05, 0.05, 0xd8a414)
      for (let k = 0; k <= 4; k++) {
        const m = p.clone().lerp(q, k / 4)
        this.beam(m, at(m.x, m.y + 1, m.z), 0.04, 0.04, 0xd8a414)
      }
    }
    for (let k = 1; k < steps; k++) {
      const p = a.clone().lerp(b, k / steps)
      this.beam(p.clone().sub(side), p.clone().add(side), 0.24, 0.04, hex)
    }
  }

  ladder(foot, top, out) {
    const across = at(-out.z, 0, out.x).multiplyScalar(0.25), hex = 0xd8a414
    for (const s of [-1, 1]) this.beam(foot.clone().addScaledVector(across, s), top.clone().addScaledVector(across, s), 0.07, 0.05, hex)
    for (let y = foot.y + 0.3; y < top.y; y += 0.3) {
      const p = foot.clone().lerp(top, (y - foot.y) / (top.y - foot.y))
      this.beam(p.clone().sub(across), p.clone().add(across), 0.03, 0.03, hex)
    }
    for (let y = foot.y + 2.4; y < top.y; y += 1.2) {
      const p = foot.clone().lerp(top, (y - foot.y) / (top.y - foot.y)), hoop = [0, 1, 2, 3, 4, 5, 6].map(k => p.clone().addScaledVector(across, 1.5 * Math.cos(Math.PI * k / 6)).addScaledVector(out, 0.75 * Math.sin(Math.PI * k / 6)))
      hoop.slice(1).forEach((q, i) => this.beam(hoop[i], q, 0.05, 0.02, hex))
    }
  }

  lattice(a, b, wide, narrow, bays, hex, { chord = 0.3, brace = 0.16, deep = 1, colourAt = () => hex, crossed = false } = {}) {
    this.frame(a, b)
    const side = SIDE.clone(), over = OVER.clone(), ring = f => {
      const r = (wide + (narrow - wide) * f) / 2, p = a.clone().lerp(b, f)
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, o]) => p.clone().addScaledVector(side, s * r).addScaledVector(over, o * r * deep))
    }
    for (let k = 0; k < bays; k++) {
      const low = ring(k / bays), high = ring((k + 1) / bays), paint = colourAt(k / bays)
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4
        this.beam(low[i], high[i], chord, chord, paint)
        this.beam(high[i], high[j], brace, brace, paint)
        this.beam(...((k + i) % 2 || crossed ? [low[i], high[j]] : [low[j], high[i]]), brace, brace, paint)
        if (crossed) this.beam(low[j], high[i], brace, brace, paint)
      }
    }
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['kind', 1]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    return geometry
  }
}
