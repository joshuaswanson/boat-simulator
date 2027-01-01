import * as THREE from 'three'
import { createWounds } from './wounds.js'
import { HOUSE, aboutHouse, chance, inHouse, level } from './swamp-land.js'
import { Shape } from './swamp-plants.js'
import { dressed } from './swamp-skin.js'
import { UNREFLECTED } from './ripples.js'

const { clamp, lerp } = THREE.MathUtils, TAU = 2 * Math.PI
const v3 = (x, y, z) => new THREE.Vector3(x, y, z), SEEN = 260

const FLOOR = 2.40, HALF = 3.1, FRONT = -1.6, BACK = 3.0, PORCH = -3.9, EAVE = FLOOR + 2.30, RIDGE = 0.7, SLOPE = 0.56, LANDING = 0.38
const roofAt = z => EAVE + SLOPE * (z < RIDGE ? z - FRONT : BACK - z)
const porchRoofAt = z => EAVE - 0.02 + 0.20 * (z - FRONT)

/** sawn timber and iron, each piece with its own colour and its own place on the grain */
class Works extends Shape {
  constructor(seed) {
    super()
    this.tints = []
    this.random = chance(seed)
  }
  paint(tint, corners) { for (let k = 0; k < corners; k++) this.tints.push(...tint) }
  /** a piece with eight corners: four at one end, and the same four at the other, going round */
  piece(ends, tint) {
    const [a, b] = ends, u = this.random(), w = this.random() * 5, long = a[0].distanceTo(b[0]), shade = 0.80 + 0.34 * this.random(), n = v3(), own = tint.map(c => c * shade)
    const middle = [...a, ...b].reduce((sum, p) => sum.add(p), v3()).divideScalar(8)
    const face = (p, q, r, s, wide, tall) => {
      n.crossVectors(q.clone().sub(p), s.clone().sub(p)).normalize()
      const turned = n.dot(p.clone().add(r).multiplyScalar(0.5).sub(middle)) < 0, o = this.count
      if (turned) n.negate()
      for (const [at, x, y] of [[p, 0, 0], [q, wide, 0], [r, wide, tall], [s, 0, tall]]) this.corner(at, n, u + x, w + y)
      this.paint(own, 4)
      this.index.push(...turned ? [o, o + 2, o + 1, o, o + 3, o + 2] : [o, o + 1, o + 2, o, o + 2, o + 3])
    }
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(a[k], a[j], b[j], b[k], a[k].distanceTo(a[j]), long) }
    for (const end of ends) face(...end, end[0].distanceTo(end[1]), end[1].distanceTo(end[2]))
  }
  /** a bar from one place to another, `wide` across `side` and `thick` the other way */
  bar(from, to, wide, thick, tint, side = null) {
    const way = to.clone().sub(from).normalize(), across = side?.clone() ?? v3(0, 1, 0)
    if (!side && Math.abs(way.y) > 0.9) across.set(1, 0, 0)
    across.addScaledVector(way, -across.dot(way)).normalize()
    const over = v3().crossVectors(way, across), round = at => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at.clone().addScaledVector(across, i * wide / 2).addScaledVector(over, j * thick / 2))
    this.piece([round(from), round(to)], tint)
  }
  pole(path, radii, sides, tint, options) {
    const before = this.count
    this.tube(path, radii, sides, options)
    this.paint(tint, this.count - before)
  }
  build() {
    const geometry = super.build()
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.tints, 3))
    return geometry
  }
}

const GREY = [0.45, 0.415, 0.365], DARK = [0.27, 0.235, 0.195], BELOW = [0.25, 0.215, 0.17], TRIM = [0.40, 0.45, 0.40], DOOR = [0.17, 0.30, 0.29], ROPE = [0.62, 0.52, 0.34], IRON = [0.10, 0.09, 0.085]
const WINDOW = { half: 0.42, from: FLOOR + 0.85, to: FLOOR + 1.85 }, DOORWAY = { half: 0.44, from: FLOOR, to: FLOOR + 2.0 }
const FRONT_HOLES = [{ at: -1.75, ...WINDOW }, { at: 0.15, ...DOORWAY }, { at: 1.9, ...WINDOW }], SIDE_HOLES = [{ at: 0.7, ...WINDOW }]

function frame() {
  const wood = new Works(5), { random } = wood, jitter = wide => wide * (random() - 0.5)
  for (const x of [-2.9, -0.97, 0.97, 2.9]) for (const z of [-3.7, -1.5, 0.7, 2.85]) {
    const lean = [jitter(0.12), jitter(0.12)], path = [], radii = []
    for (let k = 0; k <= 9; k++) { const y = -2.6 + (FLOOR - 0.33 + 2.6) * k / 9; path.push(v3(x + lean[0] * (1 - k / 9) + 0.012 * Math.sin(3 * k + x), y, z + lean[1] * (1 - k / 9) + 0.012 * Math.sin(2 * k + z))); radii.push(0.125 - 0.03 * k / 9 + jitter(0.008)) }
    wood.pole(path, radii, 11, BELOW, { along: 0.5 })
  }
  for (const z of [-3.7, -1.5, 0.7, 2.85]) wood.bar(v3(-3.2, FLOOR - 0.24, z), v3(3.2, FLOOR - 0.24, z), 0.19, 0.13, BELOW)
  for (let x = -3.0; x <= 3.01; x += 0.6) wood.bar(v3(x, FLOOR - 0.095, PORCH + 0.04), v3(x, FLOOR - 0.095, BACK), 0.11, 0.045, BELOW)
  for (const x of [-3.02, 3.02]) for (const [a, b] of [[-3.7, -1.5], [0.7, 2.85]]) {
    wood.bar(v3(x, 0.15, a), v3(x, FLOOR - 0.42, b), 0.13, 0.035, BELOW)
    wood.bar(v3(x + Math.sign(x) * 0.037, FLOOR - 0.42, a), v3(x + Math.sign(x) * 0.037, 0.15, b), 0.13, 0.035, BELOW)
  }
  for (const [a, b] of [[-2.9, -0.97], [2.9, 0.97]]) wood.bar(v3(a, 0.35, 2.98), v3(b, FLOOR - 0.42, 2.98), 0.13, 0.035, BELOW)
  wood.bar(v3(-2.9, 0.35, -3.83), v3(-0.97, FLOOR - 0.42, -3.83), 0.13, 0.035, BELOW)

  for (let z = PORCH + 0.07; z < FRONT + 0.05; z += 0.145) {
    const break_ = lerp(-1.8, 1.8, random()), y = FLOOR - 0.02
    wood.bar(v3(-3.24 + jitter(0.07), y, z), v3(break_ - 0.003, y + jitter(0.008), z), 0.139, 0.036, GREY, v3(0, 0, 1))
    wood.bar(v3(break_ + 0.003, y + jitter(0.008), z), v3(3.24 + jitter(0.07), y, z), 0.139, 0.036, GREY, v3(0, 0, 1))
  }
  wood.bar(v3(-HALF, FLOOR - 0.02, (FRONT + BACK) / 2 + 0.05), v3(HALF, FLOOR - 0.02, (FRONT + BACK) / 2 + 0.05), BACK - FRONT - 0.1, 0.036, BELOW, v3(0, 0, 1))

  /** upright boards with a batten over every joint; `place` turns a distance along the wall, a height and a distance out from it into a place */
  function wall(from, to, top, holes, place, tint) {
    const edges = [from, to], WIDE = 0.235
    for (let at = from + WIDE; at < to - 0.1; at += WIDE) if (holes.every(h => Math.abs(at - h.at) > h.half + 0.05 || Math.abs(at - h.at) < h.half - 0.05)) edges.push(at)
    for (const h of holes) edges.push(h.at - h.half, h.at + h.half)
    edges.sort((a, b) => a - b)
    const holeAt = at => holes.find(h => Math.abs(at - h.at) < h.half)
    const upright = (a, b, low, high, out, thick, colour) => {
      const ends = [[a, low(a)], [a, high(a)]].map(() => null)
      ends[0] = [place(a, low(a), out), place(b, low(b), out), place(b, low(b), out + thick), place(a, low(a), out + thick)]
      ends[1] = [place(a, high(a), out), place(b, high(b), out), place(b, high(b), out + thick), place(a, high(a), out + thick)]
      wood.piece(ends, colour)
    }
    const foot = FLOOR - 0.14
    for (let k = 1; k < edges.length; k++) {
      const a = edges[k - 1], b = edges[k], hole = holeAt((a + b) / 2), ragged = foot - 0.05 * random(), out = 0.006 * random()
      for (const [low, high] of hole ? [[() => ragged, () => hole.from], [() => hole.to, top]] : [[() => ragged, top]]) if (high(a) - low(a) > 0.02) upright(a + 0.002, b - 0.002, low, high, out, 0.022, tint)
      if (k === edges.length - 1) continue
      const beside = holes.some(h => Math.abs(Math.abs(b - h.at) - h.half) < 0.01), hole2 = holeAt(b)
      if (beside) continue
      for (const [low, high] of hole2 ? [[() => ragged, () => hole2.from - 0.06], [() => hole2.to + 0.06, top]] : [[() => ragged, top]]) if (high(b) - low(b) > 0.05) upright(b - 0.022, b + 0.022, low, high, 0.026, 0.016, tint)
    }
    for (const h of holes) {
      for (const side of [-1, 1]) wood.bar(place(h.at + side * (h.half + 0.035), h.from - 0.05, 0.035), place(h.at + side * (h.half + 0.035), h.to + 0.09, 0.035), 0.09, 0.034, TRIM, place(1, 0, 0).sub(place(0, 0, 0)))
      wood.bar(place(h.at - h.half - 0.11, h.to + 0.045, 0.040), place(h.at + h.half + 0.11, h.to + 0.045, 0.040), 0.10, 0.044, TRIM)
      if (h.from === FLOOR) continue
      wood.bar(place(h.at - h.half - 0.13, h.from - 0.035, 0.055), place(h.at + h.half + 0.13, h.from - 0.035, 0.055), 0.04, 0.10, TRIM)
      wood.bar(place(h.at, h.from, -0.022), place(h.at, h.to, -0.022), 0.028, 0.026, TRIM, place(1, 0, 0).sub(place(0, 0, 0)))
      for (const [y, tall] of [[h.from + 0.025, 0.05], [(h.from + h.to) / 2, 0.045], [h.to - 0.02, 0.04]]) wood.bar(place(h.at - h.half, y, -0.018), place(h.at + h.half, y, -0.018), tall, 0.034, TRIM)
    }
  }
  const front = (at, y, out) => v3(at, y, FRONT - out), back = (at, y, out) => v3(at, y, BACK + out)
  wall(-HALF, HALF, () => EAVE - 0.05, FRONT_HOLES, front, GREY)
  wall(-HALF, HALF, () => EAVE - 0.05, [], back, GREY)
  for (const side of [-1, 1]) {
    const place = (at, y, out) => v3(side * (HALF + out), y, at)
    wall(FRONT, RIDGE, z => roofAt(z) - 0.05, [], place, GREY)
    wall(RIDGE, BACK, z => roofAt(z) - 0.05, [], place, GREY)
    for (const z of [FRONT, BACK]) wood.bar(v3(side * (HALF + 0.012), FLOOR - 0.16, z), v3(side * (HALF + 0.012), EAVE - 0.05, z), 0.11, 0.11, TRIM)
  }

  for (let k = 0; k < 5; k++) { const x = 0.15 - 0.352 + 0.176 * k; wood.bar(v3(x, FLOOR + 0.012, FRONT + 0.012), v3(x, FLOOR + 1.99, FRONT + 0.012), 0.172, 0.03, DOOR, v3(1, 0, 0)) }
  for (const y of [0.32, 1.02, 1.72]) wood.bar(v3(-0.24, FLOOR + y, FRONT - 0.014), v3(0.54, FLOOR + y, FRONT - 0.014), 0.11, 0.022, DOOR)
  wood.bar(v3(-0.20, FLOOR + 0.40, FRONT - 0.0135), v3(0.50, FLOOR + 0.95, FRONT - 0.0135), 0.10, 0.021, DOOR)
  wood.bar(v3(-0.20, FLOOR + 1.10, FRONT - 0.0135), v3(0.50, FLOOR + 1.65, FRONT - 0.0135), 0.10, 0.021, DOOR)

  for (const x of [-3.05, -1.05, 1.05, 3.05]) wood.bar(v3(x, FLOOR, PORCH + 0.12), v3(x + jitter(0.03), porchRoofAt(PORCH + 0.12) - 0.16, PORCH + 0.12), 0.10, 0.10, GREY)
  wood.bar(v3(-3.35, porchRoofAt(PORCH + 0.12) - 0.10, PORCH + 0.12), v3(3.35, porchRoofAt(PORCH + 0.12) - 0.10, PORCH + 0.12), 0.13, 0.08, GREY)
  for (let x = -3.3; x <= 3.31; x += 0.66) {
    wood.bar(v3(x, porchRoofAt(PORCH - 0.16) - 0.045, PORCH - 0.16), v3(x, porchRoofAt(FRONT - 0.03) - 0.045, FRONT - 0.03), 0.085, 0.045, DARK)
    for (const end of [FRONT - 0.02, BACK + 0.24]) wood.bar(v3(x, roofAt(end) - 0.055, end), v3(x, roofAt(RIDGE) - 0.055, RIDGE), 0.085, 0.045, DARK)
  }
  for (const x of [-3.42, 3.42]) for (const end of [FRONT - 0.08, BACK + 0.26]) wood.bar(v3(x, roofAt(end) - 0.055, end), v3(x, roofAt(RIDGE) - 0.055, RIDGE), 0.14, 0.026, TRIM)

  const rail = (a, b) => {
    const long = a.distanceTo(b), lifted = y => [a, b].map(p => p.clone().setY(FLOOR + y))
    wood.bar(...lifted(0.88), 0.045, 0.095, GREY)
    wood.bar(...lifted(0.14), 0.075, 0.035, GREY)
    for (let d = 0.11; d < long - 0.05; d += 0.145) if (random() > 0.05) { const p = a.clone().lerp(b, d / long); wood.bar(p.clone().setY(FLOOR + 0.14), p.clone().setY(FLOOR + 0.87), 0.03, 0.03, GREY) }
  }
  rail(v3(-3.0, 0, PORCH + 0.12), v3(-1.1, 0, PORCH + 0.12))
  rail(v3(-1.0, 0, PORCH + 0.12), v3(1.0, 0, PORCH + 0.12))
  for (const x of [-3.05, 3.05]) rail(v3(x, 0, PORCH + 0.17), v3(x, 0, FRONT - 0.05))
  for (const x of [1.12, 2.1]) wood.bar(v3(x, FLOOR - 0.03, PORCH - 0.02), v3(x, LANDING - 0.06, PORCH - 1.62), 0.23, 0.042, GREY)
  for (let k = 1; k <= 8; k++) { const y = lerp(FLOOR, LANDING, k / 9), z = PORCH - 1.52 * k / 9 - 0.02; wood.bar(v3(1.139, y, z), v3(2.081, y + jitter(0.012), z), 0.035, 0.22, GREY) }
  wood.bar(v3(2.15, FLOOR + 0.88, PORCH + 0.12), v3(3.0, FLOOR + 0.88, PORCH + 0.12), 0.045, 0.095, GREY)
  wood.bar(v3(2.18, FLOOR, PORCH + 0.12), v3(2.18, FLOOR + 0.90, PORCH + 0.12), 0.075, 0.075, GREY)
  wood.bar(v3(2.18, LANDING, PORCH - 1.55), v3(2.18, LANDING + 0.95, PORCH - 1.55), 0.07, 0.07, GREY)
  wood.bar(v3(2.18, FLOOR + 0.86, PORCH + 0.10), v3(2.18, LANDING + 0.91, PORCH - 1.58), 0.075, 0.04, GREY)
  for (let d = 2.32; d < 2.98; d += 0.145) wood.bar(v3(d, FLOOR, PORCH + 0.12), v3(d, FLOOR + 0.87, PORCH + 0.12), 0.03, 0.03, GREY)

  for (const x of [0.12, 2.68]) for (const z of [PORCH - 1.62, PORCH - 2.92]) {
    const top = LANDING + 0.42 + 0.35 * random(), tip = v3(x + jitter(0.06), top, z)
    wood.pole([v3(x + jitter(0.1), -2.6, z), v3(x, -0.6, z), tip, tip.clone().add(v3(0, 0.012, 0))], [0.115, 0.105, 0.092, 0.001], 11, BELOW, { along: 0.5 })
  }
  for (const z of [PORCH - 1.62, PORCH - 2.92]) wood.bar(v3(0.10, LANDING - 0.115, z + 0.12), v3(2.70, LANDING - 0.115, z + 0.12), 0.15, 0.06, BELOW)
  for (let x = 0.30; x < 2.55; x += 0.152) wood.bar(v3(x, LANDING - 0.02 + jitter(0.008), PORCH - 1.44 + jitter(0.05)), v3(x, LANDING - 0.02 + jitter(0.008), PORCH - 2.96 + jitter(0.08)), 0.146, 0.036, GREY, v3(1, 0, 0))

  const seat = v3(-2.15, FLOOR, -2.62), sit = (x, y, z) => seat.clone().add(v3(x, y, z))
  for (const x of [-0.24, 0.24]) {
    const rocker = Array.from({ length: 9 }, (_, k) => { const a = (k / 8 - 0.5) * 0.95; return sit(x, 0.022 + 0.9 * (1 - Math.cos(a)), -0.9 * Math.sin(a) + 0.04) })
    for (let k = 1; k < 9; k++) wood.bar(rocker[k - 1], rocker[k], 0.042, 0.03, DARK)
    wood.bar(sit(x, 0.045, -0.20), sit(x, 0.64, -0.22), 0.036, 0.036, DARK)
    wood.bar(sit(x, 0.045, 0.21), sit(x, 1.12, 0.40), 0.038, 0.036, DARK)
    wood.bar(sit(x, 0.65, -0.27), sit(x, 0.65, 0.31), 0.026, 0.075, DARK)
  }
  for (let z = -0.20; z < 0.25; z += 0.074) wood.bar(sit(-0.25, 0.40, z), sit(0.25, 0.40, z), 0.018, 0.066, DARK)
  for (let x = -0.18; x <= 0.181; x += 0.09) wood.bar(sit(x, 0.42, 0.275), sit(x, 1.08, 0.393), 0.052, 0.014, DARK, v3(1, 0, 0))
  for (const [y, z] of [[1.09, 0.395], [0.47, 0.285]]) wood.bar(sit(-0.24, y, z), sit(0.24, y, z), 0.085, 0.022, DARK)

  for (let row = 0; row < 4; row++) for (let k = 0; k < 6 - row; k++) {
    const at = v3(2.0 + 0.145 * (k + row / 2), FLOOR + 0.072 + 0.125 * row, FRONT - 0.30), r = 0.066 + jitter(0.012)
    wood.pole([at.clone().add(v3(0, 0, -0.225)), at.clone().add(v3(0, 0, -0.22)), at.clone().add(v3(0, 0, 0.22)), at.clone().add(v3(0, 0, 0.225))], [0.001, r, r, 0.001], 9, k % 2 ? BELOW : DARK, { along: 0.8 })
  }
  for (const [x, tip] of [[-0.85, 0.12], [-0.72, -0.05]]) wood.pole([v3(x, FLOOR + 0.01, FRONT - 0.42), v3(x + tip * 0.5, FLOOR + 1.0, FRONT - 0.24), v3(x + tip, FLOOR + 1.93, FRONT - 0.058)], [0.013, 0.010, 0.005], 6, ROPE)

  const cage = v3(0.62, LANDING, PORCH - 2.42)
  for (const lifted of [0, 0.33]) for (let k = 0; k <= 5; k++) {
    const y = cage.y + 0.012 + lifted, s = -0.29 + 0.116 * k, skew = lifted ? 0.05 : 0, at = (a, h, b) => v3(cage.x + a + skew, y + h, cage.z + b + skew)
    for (const h of [0, 0.30]) { wood.bar(at(-0.29, h, s), at(0.29, h, s), 0.009, 0.009, IRON); wood.bar(at(s, h, -0.29), at(s, h, 0.29), 0.009, 0.009, IRON) }
    for (const e of [-0.29, 0.29]) { wood.bar(at(s, 0, e), at(s, 0.30, e), 0.009, 0.009, IRON); wood.bar(at(e, 0, s), at(e, 0.30, s), 0.009, 0.009, IRON); wood.bar(at(-0.29, 0.06 * k, e), at(0.29, 0.06 * k, e), 0.009, 0.009, IRON); wood.bar(at(e, 0.06 * k, -0.29), at(e, 0.06 * k, 0.29), 0.009, 0.009, IRON) }
  }
  const coil = Array.from({ length: 90 }, (_, k) => v3(2.68 + (0.112 + 0.004 * Math.sin(k)) * Math.cos(k * 0.42), LANDING + 0.10 + 0.0021 * k, PORCH - 2.92 + (0.112 + 0.004 * Math.sin(k)) * Math.sin(k * 0.42)))
  wood.pole(coil, coil.map(() => 0.015), 6, ROPE, { along: 4 })
  return wood.build()
}

function ironwork() {
  const tin = new Works(9), { random } = tin, PLAIN = [0.60, 0.60, 0.58]
  /** a sheet of corrugated iron, its waves running down the slope */
  function sheet(x, wide, high, low) {
    const waves = Math.round(wide / 0.076), across = waves * 6, lift = 0.012 + 0.010 * random(), skew = 0.02 * (random() - 0.5), first = tin.count, u = random() * 7, w = random() * 7, shade = 0.75 + 0.45 * random(), down = low.clone().sub(high), long = down.length(), n = v3(), up = v3(0, -down.z, down.y).normalize()
    if (up.y < 0) up.negate()
    for (let i = 0; i <= across; i++) for (const t of [0, 0.5, 1]) {
      const a = TAU * i / 6, sag = -0.012 * Math.sin(Math.PI * t), at = high.clone().addScaledVector(down, t * (1 + skew)).addScaledVector(up, 0.010 * Math.sin(a) + lift + sag)
      at.x = x + wide * i / across + skew * t
      n.copy(up).addScaledVector(v3(1, 0, 0), -0.010 * Math.cos(a) * TAU / 0.076).normalize()
      tin.corner(at, n, u + (at.x - x), w + long * t)
      tin.paint(PLAIN.map(c => c * shade), 1)
    }
    for (let i = 0; i < across; i++) for (const t of [0, 1]) { const o = first + 3 * i + t; tin.index.push(o, o + 1, o + 3, o + 1, o + 4, o + 3) }
  }
  for (let k = 0; k < 10; k++) {
    const x = -3.52 + 0.704 * k
    sheet(x, 0.76, v3(0, roofAt(RIDGE), RIDGE - 0.02), v3(0, roofAt(FRONT - 0.12), FRONT - 0.12))
    sheet(x, 0.76, v3(0, roofAt(RIDGE), RIDGE + 0.02), v3(0, roofAt(BACK + 0.34), BACK + 0.34))
    sheet(x, 0.76, v3(0, porchRoofAt(FRONT - 0.02), FRONT - 0.02), v3(0, porchRoofAt(PORCH - 0.30), PORCH - 0.30))
  }
  for (const side of [-1, 1]) tin.bar(v3(-3.54, roofAt(RIDGE) + 0.022, RIDGE + side * 0.085), v3(3.60, roofAt(RIDGE) + 0.022, RIDGE + side * 0.085), 0.20, 0.004, PLAIN, v3(0, -SLOPE * side, 1))
  const pipe = v3(1.75, 0, 1.75), foot = roofAt(pipe.z)
  tin.pole([pipe.clone().setY(foot - 0.15), pipe.clone().setY(foot + 0.06), pipe.clone().setY(foot + 0.07), pipe.clone().setY(foot + 1.18)], [0.17, 0.12, 0.078, 0.078], 18, IRON.map(c => 2.4 * c))
  tin.pole([0, 0.005, 0.10, 0.13].map(h => pipe.clone().setY(foot + 1.27 + h)), [0.001, 0.17, 0.04, 0.001], 18, IRON.map(c => 2.4 * c))
  for (let k = 0; k < 3; k++) { const a = TAU * k / 3, c = 0.076 * Math.cos(a), s = 0.076 * Math.sin(a); tin.bar(v3(pipe.x + c, foot + 1.15, pipe.z + s), v3(pipe.x + c, foot + 1.29, pipe.z + s), 0.016, 0.006, IRON) }
  const barrel = v3(2.72, FLOOR, -3.35), rings = [0, 0.001, 0.02, 0.28, 0.29, 0.30, 0.57, 0.58, 0.59, 0.84, 0.86, 0.86, 0.80, 0.80]
  tin.pole(rings.map((h, k) => barrel.clone().setY(FLOOR + 0.004 + h + k * 1e-4)), [0.001, 0.27, 0.275, 0.275, 0.284, 0.275, 0.275, 0.284, 0.275, 0.275, 0.282, 0.262, 0.262, 0.001], 26, [0.20, 0.27, 0.30])
  const pail = v3(-1.42, FLOOR, -3.35)
  tin.pole([0, 0.001, 0.26, 0.265, 0.262, 0.03, 0.03].map((h, k) => pail.clone().setY(FLOOR + 0.004 + h + k * 1e-4)), [0.001, 0.10, 0.14, 0.146, 0.136, 0.098, 0.001], 20, PLAIN)
  return tin.build()
}

const LAMP = v3(-0.62, FLOOR + 1.62, -2.75)
function lantern() {
  const iron = new Works(12), at = h => LAMP.clone().add(v3(0, h, 0)), hook = porchRoofAt(LAMP.z) - 0.02 - LAMP.y
  iron.pole([0, 0.002, 0.045, 0.055, 0.06].map(at), [0.001, 0.07, 0.07, 0.045, 0.001], 16, IRON)
  iron.pole([0.205, 0.207, 0.235, 0.27, 0.30, 0.302].map(at), [0.001, 0.055, 0.062, 0.03, 0.03, 0.001], 16, IRON)
  for (const side of [-1, 1]) iron.pole([v3(0.066 * side, 0.03, 0), v3(0.088 * side, 0.14, 0), v3(0.058 * side, 0.25, 0)].map(p => p.add(LAMP)), [0.005, 0.005, 0.005], 6, IRON)
  iron.pole([v3(-0.07, 0.16, 0), v3(-0.05, 0.36, 0), v3(0, 0.42, 0), v3(0.05, 0.36, 0), v3(0.07, 0.16, 0)].map(p => p.add(LAMP)), [0.003, 0.003, 0.003, 0.003, 0.003], 5, IRON)
  iron.pole([at(0.415), at(hook)], [0.004, 0.004], 5, IRON)
  const boards = porchRoofAt(LAMP.z) - 0.05
  iron.bar(v3(-0.70, boards, LAMP.z), v3(-0.60, boards, LAMP.z), 0.02, 0.02, IRON)
  return iron.build()
}

/** what is lit from within: the panes, behind which a curtain hangs to either side, and the lantern's chimney */
function lights() {
  const shape = new Works(3), pane = (corners, normal) => {
    const o = shape.count
    corners.forEach((p, k) => shape.corner(p, normal, k === 1 || k === 2 ? 1 : 0, k > 1 ? 1 : 0))
    shape.paint([1, 1, 1], 4)
    shape.index.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  for (const h of FRONT_HOLES) if (h.from !== FLOOR) pane([[-1, h.from], [1, h.from], [1, h.to], [-1, h.to]].map(([s, y]) => v3(h.at + s * h.half, y, FRONT + 0.03)), v3(0, 0, -1))
  const before = shape.count
  shape.tube([0.05, 0.08, 0.13, 0.18, 0.21].map(h => LAMP.clone().add(v3(0, h, 0))), [0.030, 0.046, 0.052, 0.042, 0.030], 14)
  for (let k = before; k < shape.count; k++) { shape.uv[2 * k] = 5; shape.uv[2 * k + 1] = (shape.position[3 * k + 1] - LAMP.y) / 0.21 }
  shape.paint([1, 1, 1], shape.count - before)
  return shape.build()
}

const WEATHERED = /* glsl */`
  float wet_ = 0.0;
  {
    float y_ = vPlace.y, marked_ = y_ + uLevel;
    vec2 grain_ = vMapUv;
    float fibres_ = smooth_(vec2(grain_.x * 210.0, grain_.y * 5.0)) * 0.55 + smooth_(vec2(grain_.x * 90.0 + 2.0 * smooth_(grain_ * vec2(9.0, 2.0)), grain_.y * 1.8)) * 0.45, blotch_ = smooth_(vOwn.xz * 1.7 + vOwn.y * 2.3) * 0.6 + smooth_(vOwn.xy * 7.0 + vOwn.z * 5.0) * 0.4;
    float cracks_ = smoothstep(0.80, 0.93, smooth_(vec2(grain_.x * 120.0, grain_.y * 1.3 + 40.0)));
    diffuseColor.rgb *= 0.50 + 0.85 * fibres_;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.52, 0.40), 0.75 * smoothstep(0.42, 0.72, blotch_));
    diffuseColor.rgb *= 1.0 - 0.62 * cracks_;
    float mossy_ = smoothstep(0.52, 0.74, smooth_(vOwn.xz * 3.1 + vOwn.y * 1.3) * 0.55 + smooth_(vOwn.xy * 13.0 + vOwn.z * 11.0) * 0.45 + 0.30 * exp(-max(marked_, 0.0) * 0.9) - 0.09);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.045, 0.060, 0.014), vec3(0.115, 0.140, 0.034), fibres_), 0.8 * mossy_);
    float runs_ = smooth_(vec2(grain_.x * 40.0, grain_.y * 1.3)), slime_ = 1.0 - smoothstep(0.75, 1.0, y_ / (0.10 + 0.50 * runs_ * runs_ + 0.10 * blotch_));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.040, 0.020), 0.72 * (1.0 - smoothstep(0.3, 0.9, marked_ + 0.3 * runs_)));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.030, 0.034, 0.008), vec3(0.095, 0.110, 0.018), runs_), 0.88 * slime_);
    wet_ = slime_;
  }`
const RUSTED = /* glsl */`
  float rust_ = 0.0;
  {
    vec2 at_ = vMapUv;
    float big_ = cloudy_(at_ * 1.15 + 3.0), streaks_ = smooth_(vec2(at_.x * 26.0, at_.y * 1.1)) * 0.6 + smooth_(vec2(at_.x * 61.0, at_.y * 2.7)) * 0.4, fine_ = smooth_(at_ * 95.0) * 0.5 + smooth_(at_ * 31.0) * 0.5;
    rust_ = smoothstep(0.40, 0.62, big_ * 0.62 + streaks_ * 0.40 + 0.14 * (fine_ - 0.5));
    vec3 bright_ = mix(vec3(0.33, 0.125, 0.040), vec3(0.125, 0.045, 0.020), smooth_(at_ * 5.0 + 20.0)) * (0.65 + 0.7 * fine_);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.72 + 0.4 * fine_), bright_, 0.92 * rust_);
    float mossy_ = smoothstep(0.60, 0.74, cloudy_(vOwn.xz * 0.9 + 50.0) + 0.12 * (fine_ - 0.5)) * smoothstep(3.6, 4.2, vOwn.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.050, 0.062, 0.014), vec3(0.120, 0.135, 0.034), fine_), 0.85 * mossy_);
    rust_ = max(rust_, mossy_);
  }`

const PUFFS = 44
function smoke() {
  const geometry = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2))
  geometry.setAttribute('puff', new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, (_, k) => k / PUFFS), 1))
  geometry.instanceCount = PUFFS
  const uniforms = { uTime: { value: 0 }, uShown: { value: 1 } }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: /* glsl */`
      attribute float puff;
      uniform float uTime;
      varying vec2 vAt;
      varying float vAge, vLot;
      void main() {
        vAge = fract(puff + uTime / 11.0);
        vLot = puff;
        vAt = uv * 2.0 - 1.0;
        vec3 at = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz + vec3(1.7 * vAge * vAge + 0.12 * sin(uTime * 0.6 + 9.0 * vAge), 5.0 * vAge, 0.9 * vAge * vAge + 0.10 * cos(uTime * 0.5 + 7.0 * vAge));
        vec4 seen = viewMatrix * vec4(at, 1.0);
        seen.xy += position.xy * (0.13 + 0.95 * vAge);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uShown;
      varying vec2 vAt;
      varying float vAge, vLot;
      float lot(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float soft(vec2 p) { vec2 c = floor(p), f = p - c; f = f * f * (3.0 - 2.0 * f); return mix(mix(lot(c), lot(c + vec2(1.0, 0.0)), f.x), mix(lot(c + vec2(0.0, 1.0)), lot(c + 1.0), f.x), f.y); }
      void main() {
        float wisps = soft(vAt * 1.7 + 40.0 * vLot + uTime * 0.12) * 0.6 + soft(vAt * 4.1 + 70.0 * vLot - uTime * 0.2) * 0.4, body = 1.0 - smoothstep(0.15, 1.0, length(vAt) + 0.55 * (wisps - 0.5));
        gl_FragColor = vec4(vec3(0.80, 0.81, 0.80), uShown * 0.30 * body * smoothstep(0.0, 0.05, vAge) * pow(1.0 - vAge, 1.5));
      }`,
  }))
  mesh.frustumCulled = false
  mesh.layers.set(UNREFLECTED)
  return { mesh, uniforms }
}

export function createHouse(land) {
  const shown = new THREE.InstancedBufferAttribute(new Float32Array([1]), 1), place = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(HOUSE.turn), smokes = smoke(), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  blank.needsUpdate = true
  const looks = {
    wood: dressed(new THREE.MeshStandardMaterial({ vertexColors: true, map: blank, roughness: 0.9, alphaToCoverage: true }), { key: 'house wood', colour: WEATHERED, melts: true, rough: 'mix(0.88, 0.22, wet_)' }),
    iron: dressed(new THREE.MeshStandardMaterial({ vertexColors: true, map: blank, metalness: 0.35, side: THREE.DoubleSide, alphaToCoverage: true }), { key: 'house iron', colour: RUSTED, melts: true, rough: 'mix(0.42, 0.92, rust_)' }),
    lights: dressed(new THREE.MeshStandardMaterial({ map: blank, roughness: 0.12, side: THREE.DoubleSide, alphaToCoverage: true }), {
      key: 'house lights', melts: true, colour: /* glsl */`
        {
          vec2 at_ = vMapUv;
          vec3 glows_;
          if (at_.x > 2.0) glows_ = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.72, 0.34), exp(-pow((at_.y - 0.45) * 5.0, 2.0))) * 2.6;
          else {
            float off_ = abs(at_.x - 0.5) * 2.0, hem_ = 0.50 + 0.28 * at_.y * at_.y, cloth_ = smoothstep(hem_ - 0.02, hem_ + 0.02, off_), folds_ = 0.6 + 0.4 * sin(at_.x * 95.0 + 3.0 * sin(at_.y * 4.0));
            vec3 room_ = mix(vec3(0.050, 0.024, 0.009), vec3(0.62, 0.30, 0.09), exp(-4.0 * dot(at_ - vec2(0.42, 0.62), at_ - vec2(0.42, 0.62))));
            glows_ = mix(room_, vec3(0.42, 0.19, 0.070) * folds_ * (0.55 + 0.6 * at_.y), cloth_) * (0.72 + 0.28 * smooth_(at_ * vec2(7.0, 9.0)));
          }
          glow_ = glows_;
          diffuseColor.rgb = vec3(0.02);
        }`, declare: '', glows: true,
    }),
  }
  const parts = [[frame(), looks.wood], [ironwork(), looks.iron], [lantern(), looks.iron], [lights(), looks.lights]].map(([geometry, material], k) => {
    geometry.setAttribute('shown', shown)
    const mesh = new THREE.InstancedMesh(geometry, material, 1)
    Object.assign(mesh, { castShadow: k < 3, receiveShadow: k < 3, frustumCulled: false })
    land.add(mesh)
    return mesh
  })
  land.add(smokes.mesh)
  const ROOF_HIGH = 5.4, FLATTEST = 0.14, squash = new THREE.Vector3()
  const ray = new THREE.Raycaster()
  let boards = null, wounds = null, stands = 1, lastSettled = [0, 0, 0, 0]
  const chimney = v3(1.75, roofAt(1.75) + 1.24, 1.75), eye = [0, 0, 0], boat = [0, 0, 0]

  /** whether the house stands between the camera and the boat, or about the camera itself */
  function blocks(here, camera, spread) {
    if (!aboutHouse(here.x, here.y)) return false
    ;[eye[0], eye[2]] = inHouse(here.x + camera.x, here.y + camera.z)
    ;[boat[0], boat[2]] = inHouse(here.x, here.y)
    eye[1] = camera.y + level.value
    boat[1] = 0.6 + level.value
    if (Math.hypot(boat[0], boat[2]) > 60) return false
    let from = 0, to = 0.96
    for (const [k, low, high] of [[0, -3.7 - spread, 3.7 + spread], [1, 0.8, 7.2], [2, -4.4 - spread, 3.6 + spread]]) {
      const way = boat[k] - eye[k]
      if (Math.abs(way) < 1e-6) { if (eye[k] < low || eye[k] > high) return false; continue }
      const a = (low - eye[k]) / way, b = (high - eye[k]) / way
      from = Math.max(from, Math.min(a, b))
      to = Math.min(to, Math.max(a, b))
    }
    return from < to
  }

  return {
    /** Where a shot from `from` on its way `toward`, no further than `far`, goes through the boards, all in the scene; it leaves a hole there. */
    shotThrough(from, toward, far, size) {
      if (stands < 1 || !parts[0].visible) return null
      if (!boards) {
        boards = new THREE.Mesh(parts[0].geometry, looks.wood)
        boards.matrixAutoUpdate = false
        boards.layers.mask = 0
        land.add(boards)
        wounds = createWounds()
      }
      parts[0].getMatrixAt(0, boards.matrix)
      boards.updateMatrixWorld(true)
      boards.layers.mask = 1
      ray.set(from, toward)
      ray.far = far
      const [met] = ray.intersectObject(boards, false)
      if (met) wounds.open(boards, from, toward, { severity: 1, size, raked: 0, of: 'wood', most: 0 })
      boards.layers.mask = 0
      return met?.point ?? null
    },
    /** Presses the house down under something `over` the water. Returns whether that changed it. */
    crush(over) {
      const to = clamp(over / ROOF_HIGH, FLATTEST, 1)
      if (to >= stands) return false
      stands = to
      this.settle(...lastSettled)
      return true
    },
    settle(x, z, baseX, baseZ) {
      lastSettled = [x, z, baseX, baseZ]
      const near = Math.hypot(x - HOUSE.x, z - HOUSE.z) < SEEN
      smokes.mesh.visible = near && stands === 1
      place.copy(turn).scale(squash.set(1 + 0.25 * (1 - stands), stands, 1 + 0.35 * (1 - stands)))
      place.elements[4] += 0.9 * (1 - stands)
      place.setPosition(HOUSE.x - baseX, 0, HOUSE.z - baseZ)
      if (boards) { boards.matrix.copy(place); boards.visible = near && stands === 1 }
      for (const mesh of parts) {
        mesh.visible = near
        mesh.setMatrixAt(0, place)
        mesh.instanceMatrix.needsUpdate = true
      }
      smokes.mesh.position.copy(chimney).applyMatrix4(place)
    },
    update(dt, here, camera, aboard) {
      smokes.uniforms.uTime.value += dt
      const wanted = !aboard && blocks(here, camera, 0.4) ? 0 : 1, was = shown.array[0]
      if (was === wanted) return
      smokes.uniforms.uShown.value = shown.array[0] = clamp(was + Math.sign(wanted - was) * dt / 0.4, 0, 1)
      shown.needsUpdate = true
    },
  }
}
