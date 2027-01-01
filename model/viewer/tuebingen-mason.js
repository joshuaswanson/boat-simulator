import * as THREE from 'three'
import { KIND } from './tuebingen-facade.js'
import { groundUnder } from './tuebingen-houses.js'

export const ROUGH = [KIND.MASONRY, [0.37, 0.335, 0.275]], DRESSED = [KIND.CONCRETE, [0.44, 0.41, 0.35]], CONCRETE = [KIND.CONCRETE, [0.4, 0.39, 0.35]], ASPHALT = [KIND.ASPHALT, [0.2, 0.2, 0.2]], STEEL = [KIND.JOINERY, [0.15, 0.16, 0.16]], IRON = [KIND.JOINERY, [0.055, 0.075, 0.065]]

/** puts up everything of stone, concrete and steel, face by face */
export class Mason {
  position = []; uv = []; face = []; paint = []; index = []
  quad(a, b, c, d, made, uvs) {
    const first = this.position.length / 3, long = Math.hypot(b[0] - a[0], b[2] - a[2]) || Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    ;[a, b, c, d].forEach((p, k) => { this.position.push(...p); this.uv.push(...(uvs ? uvs[k] : [k === 1 || k === 2 ? long : 0, p[1]])); this.face.push(0, 0, 0, made[0]); this.paint.push(...made[1]) })
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  box(middle, way, half, low, high, made) {
    const [x, z] = middle, [c, s] = way, [along, across] = half, at = (i, j, y) => [x + i * along * c - j * across * s, y, z + i * along * s + j * across * c]
    for (const [i, j, k, l] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) this.quad(at(i, j, low), at(k, l, low), at(k, l, high), at(i, j, high), made)
    this.quad(at(-1, 1, high), at(1, 1, high), at(1, -1, high), at(-1, -1, high), made, [[0, 0], [2 * along, 0], [2 * along, 2 * across], [0, 2 * across]])
    this.quad(at(-1, -1, low), at(1, -1, low), at(1, 1, low), at(-1, 1, low), made, [[0, 0], [2 * along, 0], [2 * along, 2 * across], [0, 2 * across]])
  }
  /** a straight bar from one place to another, `thick` to either side of the line */
  bar(p, q, thick, made) {
    const long = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, side = [-(q[2] - p[2]) / long * thick, (q[0] - p[0]) / long * thick]
    const at = (v, i, j) => [v[0] + i * side[0], v[1] + j * thick, v[2] + i * side[1]]
    this.quad(at(p, 1, -1), at(q, 1, -1), at(q, 1, 1), at(p, 1, 1), made)
    this.quad(at(q, -1, -1), at(p, -1, -1), at(p, -1, 1), at(q, -1, 1), made)
    this.quad(at(p, 1, 1), at(q, 1, 1), at(q, -1, 1), at(p, -1, 1), made)
    this.quad(at(p, -1, -1), at(q, -1, -1), at(q, 1, -1), at(p, 1, -1), made)
  }
  picket([x, z], low, high, thick, made) {
    for (const [i, j, k, l] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) this.quad([x + i * thick, low, z + j * thick], [x + k * thick, low, z + l * thick], [x + k * thick, high, z + l * thick], [x + i * thick, high, z + j * thick], made)
  }
  /** steel railing along a line that may climb: posts, a handrail and upright bars between */
  railing(line, { high = 1.04, apart = 0.125, span = 1.5, made = STEEL } = {}) {
    for (let k = 1; k < line.length; k++) {
      const p = line[k - 1], q = line[k], long = Math.hypot(q[0] - p[0], q[2] - p[2]), bars = Math.max(Math.round(long / apart), 1), posts = Math.max(Math.round(long / span), 1), on = (t, up) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + up, p[2] + (q[2] - p[2]) * t]
      for (const [up, thick] of [[high, 0.026], [high - 0.1, 0.012], [0.1, 0.012]]) this.bar(on(0, up), on(1, up), thick, made)
      for (let j = 0; j < bars; j++) { const [x, y, z] = on((j + 0.5) / bars, 0); this.picket([x, z], y + 0.1, y + high - 0.1, 0.008, made) }
      for (let j = k > 1 ? 1 : 0; j <= posts; j++) { const [x, y, z] = on(j / posts, 0); this.picket([x, z], y - 0.12, y + high, 0.024, made) }
    }
  }
  /** turned about an upright axis: the outline goes from [radius, height] to [radius, height], outside to the right of its way up */
  turned([x, z], foot, outline, round, made) {
    const point = (k, [r, up]) => { const a = 2 * Math.PI * k / round; return [x + r * Math.cos(a), foot + up, z + r * Math.sin(a)] }
    for (let j = 1; j < outline.length; j++) for (let k = 0; k < round; k++) this.quad(point(k + 1, outline[j - 1]), point(k, outline[j - 1]), point(k, outline[j]), point(k + 1, outline[j]), typeof made === 'function' ? made(j) : made)
  }
  geometry() {
    const geometry = new THREE.BufferGeometry().setIndex(this.index)
    for (const [name, size] of [['position', 3], ['uv', 2], ['face', 4], ['paint', 3]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    geometry.setAttribute('ground', new THREE.Float32BufferAttribute(groundUnder(this.position), 1))
    geometry.computeVertexNormals()
    return geometry
  }
}
