import * as THREE from 'three'
import { KIND, shadowOfFacade } from './tuebingen-facade.js'
import { groundUnder } from './tuebingen-houses.js'
import { crossings, stonework } from './tuebingen-land.js'

const THICK = 2.3, COPING = 0.16, SUNK = -2.2
const ROUGH = [KIND.MASONRY, [0.37, 0.335, 0.275]], DRESSED = [KIND.CONCRETE, [0.44, 0.41, 0.35]], CONCRETE = [KIND.CONCRETE, [0.4, 0.39, 0.35]], ASPHALT = [KIND.ASPHALT, [0.2, 0.2, 0.2]], IRON = [KIND.JOINERY, [0.055, 0.075, 0.065]]

class Mason {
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
  geometry() {
    const geometry = new THREE.BufferGeometry().setIndex(this.index)
    for (const [name, size] of [['position', 3], ['uv', 2], ['face', 4], ['paint', 3]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    geometry.setAttribute('ground', new THREE.Float32BufferAttribute(groundUnder(this.position), 1))
    geometry.computeVertexNormals()
    return geometry
  }
}

function wall(mason, line) {
  let gone = 0
  for (let k = 0; k < line.length - 1; k++) {
    const [x0, z0, f0, t0] = line[k], [x1, z1, f1, t1] = line[k + 1], long = Math.hypot(x1 - x0, z1 - z0), uvs = (y0, y1, y2, y3) => [[gone, y0], [gone + long, y1], [gone + long, y2], [gone, y3]], lean = 0.10
    const front = (x, z, y, t) => [x, y, z + 0.5 + lean * (t - y)], back = (x, z, y) => [x, y, z + 0.5 - THICK]
    mason.quad(front(x0, z0, f0 - 1, t0), front(x1, z1, f1 - 1, t1), front(x1, z1, t1, t1), front(x0, z0, t0, t0), ROUGH, uvs(f0 - 1, f1 - 1, t1, t0))
    const o = 0.07, lip = (x, z, y) => [x, y, z + 0.5 + o]
    mason.quad(lip(x0, z0, t0), lip(x1, z1, t1), lip(x1, z1, t1 + COPING), lip(x0, z0, t0 + COPING), DRESSED, uvs(0, 0, COPING, COPING))
    mason.quad(lip(x0, z0, t0 + COPING), lip(x1, z1, t1 + COPING), back(x1, z1, t1 + COPING), back(x0, z0, t0 + COPING), DRESSED, uvs(0, 0, THICK, THICK))
    mason.quad(back(x1, z1, t1 + COPING), back(x0, z0, t0 + COPING), back(x0, z0, t0 - 1), back(x1, z1, t1 - 1), DRESSED, uvs(COPING, COPING, -1, -1))
    gone += long
  }
}

/** a deck carried on arches or beams between its piers */
function bridge(mason, { x, z, c, s, total, wide, feet, deck, under }) {
  const many = 96, a = [x, z], way = [c * total, s * total], half = wide / 2, rail = [0.35, 0.7, 1.08]
  const at = (t, y, j) => [a[0] + way[0] * t - j * half * s, y, a[1] + way[1] * t + j * half * c]
  for (let k = 0; k < many; k++) {
    const t = k / many, u = (k + 1) / many, x = t * total, y = u * total, edge = [[x, 0], [y, 0], [y, wide], [x, wide]]
    mason.quad(at(t, deck(t), 1), at(u, deck(u), 1), at(u, deck(u), -1), at(t, deck(t), -1), ASPHALT, edge)
    mason.quad(at(t, under(t), -1), at(u, under(u), -1), at(u, under(u), 1), at(t, under(t), 1), CONCRETE, edge)
    for (const j of [1, -1]) {
      const sides = [at(t, under(t), j), at(u, under(u), j), at(u, deck(u) + 0.18, j), at(t, deck(t) + 0.18, j)], uvs = [[x, under(t)], [y, under(u)], [y, deck(u) + 0.18], [x, deck(t) + 0.18]]
      if (j > 0) mason.quad(...sides, CONCRETE, uvs)
      else mason.quad(...sides.slice().reverse(), CONCRETE, uvs.reverse())
    }
  }
  for (const [px, pz, , , along, across] of feet) mason.box([px, pz], [c, s], [along, across], SUNK, under(((px - x) * c + (pz - z) * s) / total) + 0.4, ROUGH)
  const posts = Math.round(total / 1.6)
  for (const j of [1, -1]) {
    for (let k = 0; k <= posts; k++) { const t = k / posts, p = at(t, 0, j * (1 - 0.3 / wide)); mason.box([p[0], p[2]], [c, s], [0.03, 0.03], deck(t), deck(t) + 1.08, IRON) }
    for (const up of rail) for (let k = 0; k < 24; k++) {
      const t = k / 24, u = (k + 1) / 24, p = at(t, deck(t) + up, j * (1 - 0.3 / wide)), q = at(u, deck(u) + up, j * (1 - 0.3 / wide)), out = (v, i, y) => [v[0] - i * 0.03 * s, v[1] + y, v[2] + i * 0.03 * c]
      for (const [i, l] of [[1, 1], [-1, -1]]) { const face = [out(p, i, -0.025), out(q, i, -0.025), out(q, l, 0.025), out(p, l, 0.025)]; mason.quad(...(i > 0 ? face : face.reverse()), IRON) }
      mason.quad(out(p, 1, 0.025), out(q, 1, 0.025), out(q, -1, 0.025), out(p, -1, 0.025), IRON)
    }
  }
}

/** the saucer lamps that stand along the kerbs of the main bridge */
const LAMP = [[0.11, 0], [0.11, 0.9], [0.065, 1.0], [0.06, 4.15], [0.10, 4.2], [0.20, 4.3], [0.33, 4.52], [0.34, 4.72], [0.27, 4.74], [0.27, 4.95], [0.62, 4.97], [0.64, 5.0], [0.52, 5.1], [0.25, 5.17], [0, 5.19]], ROUND = 28
const SHADE = [KIND.JOINERY, [0.5, 0.5, 0.46]]
function lamps(mason, { x, z, c, s, total, wide, deck }) {
  for (const side of [1, -1]) for (let along = 8; along < total - 6; along += 21) {
    const off = side * (wide / 2 - 2.6), at = [x + c * along - s * off, z + s * along + c * off], foot = deck(along / total), point = (k, [r, up]) => [at[0] + r * Math.cos(2 * Math.PI * k / ROUND), foot + up, at[1] + r * Math.sin(2 * Math.PI * k / ROUND)]
    for (let j = 1; j < LAMP.length; j++) for (let k = 0; k < ROUND; k++) mason.quad(point(k + 1, LAMP[j - 1]), point(k, LAMP[j - 1]), point(k, LAMP[j]), point(k + 1, LAMP[j]), j > 4 && j < 8 ? SHADE : IRON)
  }
}

/** the boxes of geraniums along the main bridge: where each tuft stands */
export function flowerBoxes() {
  const { x, z, c, s, total, wide, deck } = crossings.find(({ main }) => main), many = Math.round(total / 0.55)
  return [1, -1].flatMap(side => Array.from({ length: many }, (_, k) => {
    const t = (k + 0.5) / many, off = side * (wide / 2 + 0.02)
    return [x + c * total * t - off * s, deck(t) + 0.72, z + s * total * t + off * c]
  }))
}
export function createStonework(land, material) {
  const mason = new Mason()
  for (const line of stonework.walls) wall(mason, line)
  for (const crossing of crossings) bridge(mason, crossing)
  lamps(mason, crossings.find(({ main }) => main))
  land.add(Object.assign(new THREE.Mesh(mason.geometry(), material), { castShadow: true, receiveShadow: true, customDepthMaterial: shadowOfFacade() }))
}
