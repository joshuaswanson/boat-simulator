import * as THREE from 'three'

/** what a piece is made of; the numbers are read by the shader in venice-skin.js */
export const PLASTER = 0, BRICK = 1, STONE = 2, TILES = 3, WOOD = 4, PAVING = 5, METAL = 6, GLASS = 7, CLOTH = 8, LEAF = 9, RUBBLE = 10
const PLOTS = 6
/** The town in square plots, each gathered on its own so that what is out of sight need not be drawn. `fine` holds what is too small to be seen from afar. */
export function plots(tile) {
  const held = new Map(), along = v => Math.floor(v / tile * PLOTS)
  return {
    get all() { return [...held.values()] },
    at(x, z) {
      const key = `${along(x)} ${along(z)}`
      if (!held.has(key)) held.set(key, { base: new Pile(), fine: new Pile(), leaves: new Pile(), sprays: new Pile() })
      return held.get(key)
    },
  }
}

/** what else the shader is told of a piece */
export const AFLOAT = 1, SPIRAL_WHITE = 2, SPIRAL_GOLD = 3, IVY = 4, BROADLEAF = 5, PETALS = 6, COURSED = 7, STACKED = 8, COVER = 9, EXPOSED = 10, HUED = 11, VARNISHED = 12, WITHIN = 13, LYING = 14, INSIDE = 15
const { cos, sin, PI, hypot } = Math

/** graphics hardware reads vertices in steps of four bytes */
function packed(normals) {
  const made = new Int8Array(normals.length / 3 * 4)
  for (let i = 0, o = 0; i < normals.length; i += 3, o += 4) {
    made[o] = Math.round(normals[i] * 127)
    made[o + 1] = Math.round(normals[i + 1] * 127)
    made[o + 2] = Math.round(normals[i + 2] * 127)
  }
  return made
}
function bytes(values) {
  const made = new Uint8Array(values.length)
  for (let i = 0; i < values.length; i++) made[i] = Math.round(Math.min(values[i], 255))
  return made
}

/** Gathers pieces of masonry into one geometry: positions in metres, each with its surface, colour, and where on that surface it lies. */
export class Pile {
  position = []; normal = []; uv = []; made = []; tint = []; index = []
  whose = 0; kind = PLASTER; seed = 0; decay = 0.5; colour = [1, 1, 1]; mark = 0
  of(kind, colour = [1, 1, 1], seed = this.seed, decay = this.decay) { return Object.assign(this, { kind, colour, seed, decay }) }
  point(p, n, u, v) {
    this.position.push(p[0], p[1], p[2])
    this.normal.push(n[0], n[1], n[2])
    this.uv.push(u, v)
    this.made.push(this.kind + 16 * (this.whose >> 8), this.seed * 255, this.decay * 255, this.mark)
    this.tint.push(this.colour[0] * 255, this.colour[1] * 255, this.colour[2] * 255, this.whose & 255)
    return this.position.length / 3 - 1
  }
  /** a flat face through corners given anticlockwise as seen, with its surface's own axes along `right` and up the face */
  face(corners, uvs) {
    const [a, b] = corners, c = corners[corners.length - 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const ax = uy * vz - uz * vy, ay = uz * vx - ux * vz, az = ux * vy - uy * vx, long = Math.sqrt(ax * ax + ay * ay + az * az) || 1, n = [ax / long, ay / long, az / long]
    const wide = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, rx = ux / wide, ry = uy / wide, rz = uz / wide, tx = n[1] * rz - n[2] * ry, ty = n[2] * rx - n[0] * rz, tz = n[0] * ry - n[1] * rx
    const first = this.position.length / 3
    for (let i = 0; i < corners.length; i++) {
      const p = corners[i]
      if (uvs) this.point(p, n, uvs[i][0], uvs[i][1])
      else this.point(p, n, p[0] * rx + p[1] * ry + p[2] * rz, p[0] * tx + p[1] * ty + p[2] * tz)
    }
    for (let i = 1; i < corners.length - 1; i++) this.index.push(first, first + i, first + i + 1)
    return this
  }
  box(x0, y0, z0, x1, y1, z1, { back = true, bottom = true } = {}) {
    const q = (...corners) => this.face(corners)
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1])
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0])
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0])
    if (back) q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0])
    if (bottom) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1])
    return this
  }
  /** a turned piece about an upright line: `rings` of [height, radius] */
  turned(x, z, rings, sides = 8) {
    const first = this.position.length / 3
    let along = 0
    rings.forEach(([y, r], k) => {
      const [yb, rb] = rings[Math.max(k - 1, 0)], [ya, ra] = rings[Math.min(k + 1, rings.length - 1)], steep = hypot(ya - yb, ra - rb) || 1, out = (ya - yb) / steep, up = (rb - ra) / steep
      if (k) along += hypot(y - yb, r - rb)
      for (let i = 0; i <= sides; i++) {
        const a = 2 * PI * i / sides
        this.point([x + r * cos(a), y, z - r * sin(a)], [out * cos(a), up, -out * sin(a)], a * (this.mark === SPIRAL_WHITE || this.mark === SPIRAL_GOLD ? 1 : 0.4), along)
      }
    })
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < sides; i++) {
      const o = first + k * (sides + 1) + i, p = o + sides + 1
      this.index.push(o, o + 1, p, o + 1, p + 1, p)
    }
    return this
  }
  /** a round bar between two places */
  bar(a, b, r, sides = 5) {
    const along = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), long = along.length()
    along.divideScalar(long)
    const side = Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), up = new THREE.Vector3().crossVectors(along, side).normalize(), over = new THREE.Vector3().crossVectors(up, along), first = this.position.length / 3
    for (const [p, v] of [[a, 0], [b, long]]) for (let i = 0; i <= sides; i++) {
      const t = 2 * PI * i / sides, n = [0, 1, 2].map(k => up.getComponent(k) * cos(t) + over.getComponent(k) * sin(t))
      this.point([p[0] + r * n[0], p[1] + r * n[1], p[2] + r * n[2]], n, i / sides * 2 * PI * r, v)
    }
    for (let i = 0; i < sides; i++) { const o = first + i, p = o + sides + 1; this.index.push(o, p, o + 1, o + 1, p, p + 1) }
    return this
  }
  /** a smooth sheet through rows of equally many places, seen from the side where the rows run rightward and follow one another upward */
  sheet(rows, close = false) {
    const wide = rows[0].length, first = this.position.length / 3, at = (j, i) => rows[Math.min(Math.max(j, 0), rows.length - 1)][close ? (i + wide - 1) % (wide - 1) : Math.min(Math.max(i, 0), wide - 1)]
    let along = 0
    rows.forEach((row, j) => {
      if (j) along += hypot(...[0, 1, 2].map(c => row[wide >> 1][c] - rows[j - 1][wide >> 1][c]))
      let across = 0
      row.forEach((p, i) => {
        if (i) across += hypot(...[0, 1, 2].map(c => p[c] - row[i - 1][c]))
        const [ux, uy, uz] = [0, 1, 2].map(c => at(j, i + 1)[c] - at(j, i - 1)[c]), [vx, vy, vz] = [0, 1, 2].map(c => at(j + 1, i)[c] - at(j - 1, i)[c]), n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], long = hypot(...n) || 1
        this.point(p, n.map(v => v / long), across, along)
      })
    })
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < wide - 1; i++) { const o = first + j * wide + i, p = o + wide; this.index.push(o, o + 1, p + 1, o, p + 1, p) }
    return this
  }
  /** a strip between two outlines of equally many places, seen from the side where the first runs clockwise about the second */
  strip(outer, inner) {
    let along = 0
    for (let i = 0; i < inner.length - 1; i++) {
      const across = hypot(...[0, 1, 2].map(c => outer[i][c] - inner[i][c])), next = along + hypot(...[0, 1, 2].map(c => (outer[i + 1][c] + inner[i + 1][c] - outer[i][c] - inner[i][c]) / 2))
      this.face([outer[i], inner[i], inner[i + 1], outer[i + 1]], [[0, along], [across, along], [across, next], [0, next]])
      along = next
    }
    return this
  }
  /** everything so far; which building each piece belongs to is held in the high bits of its kind and in what would be the opacity of its colour */
  geometry() {
    const made = new THREE.BufferGeometry()
    made.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.position), 3))
    made.setAttribute('normal', new THREE.BufferAttribute(packed(this.normal), 4, true))
    made.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2))
    made.setAttribute('made', new THREE.BufferAttribute(bytes(this.made), 4))
    made.setAttribute('tint', new THREE.BufferAttribute(bytes(this.tint), 4, true))
    made.setIndex(new THREE.BufferAttribute(this.position.length / 3 > 65535 ? new Uint32Array(this.index) : new Uint16Array(this.index), 1))
    return made
  }
}
