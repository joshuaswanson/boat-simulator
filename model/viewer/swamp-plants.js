import * as THREE from 'three'
import { TRUNK, chance } from './swamp-land.js'

const { smoothstep, lerp } = THREE.MathUtils
const TAU = 2 * Math.PI, UP = new THREE.Vector3(0, 1, 0), v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/** gathers shapes into one mesh; `sway` holds how far each corner gives to the wind and when */
export class Shape {
  constructor() { Object.assign(this, { position: [], normal: [], uv: [], sway: [], index: [], own: null, rooted: [] }) }
  /** what follows is one plant, standing at `x`, `z` and `round` about it, which a boat moves as a whole */
  plant(x, z, round) { this.own = [x, z, round] }
  get count() { return this.position.length / 3 }
  corner(p, n, u, v, gives = 0, phase = 0) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.sway.push(gives, phase)
    if (this.own) this.rooted.push(...this.own)
  }
  tube(path, radii, sides, { around = 1, along = 0.5, flutes = () => 1, phase = 0, gives = () => 0 } = {}) {
    const first = this.count, side = v3(), over = v3(), way = v3(), n = v3(), p = v3()
    let gone = 0
    path.forEach((at, i) => {
      way.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]).normalize()
      if (!i) side.crossVectors(way, Math.abs(way.y) > 0.9 ? v3(1, 0, 0) : UP).normalize()
      side.addScaledVector(way, -side.dot(way)).normalize()
      over.crossVectors(way, side)
      if (i) gone += at.distanceTo(path[i - 1])
      const lean = i && i < path.length - 1 ? (radii[i - 1] - radii[i + 1]) / Math.max(path[i + 1].distanceTo(path[i - 1]), 1e-3) : 0
      for (let k = 0; k <= sides; k++) {
        const a = TAU * k / sides, r = radii[i] * flutes(a, i), before = radii[i] * flutes(a - 0.06, i), after = radii[i] * flutes(a + 0.06, i), skew = (before - after) / 0.12 / Math.max(r, 1e-3)
        n.copy(side).multiplyScalar(Math.cos(a) - skew * Math.sin(a)).addScaledVector(over, Math.sin(a) + skew * Math.cos(a)).addScaledVector(way, lean).normalize()
        p.copy(at).addScaledVector(side, r * Math.cos(a)).addScaledVector(over, r * Math.sin(a))
        this.corner(p, n, around * k / sides, gone * along, gives(i), phase)
      }
      if (i) for (let k = 0; k < sides; k++) {
        const o = first + (i - 1) * (sides + 1) + k
        this.index.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1)
      }
    })
    return this
  }
  card(at, way, across, long, wide, cell, normal, { bend = 0, gives = 1, phase = 0, pieces = 1 } = {}) {
    const first = this.count, p = v3(), droop = v3(0, -1, 0)
    for (let i = 0; i <= pieces; i++) for (const k of [0, 1]) {
      const t = i / pieces
      p.copy(at).addScaledVector(way, long * t).addScaledVector(across, wide * (k - 0.5)).addScaledVector(droop, bend * t * t)
      this.corner(p, normal, cell[0] + cell[2] * k, cell[1] + cell[3] * (1 - t), gives * t, phase)
    }
    for (let i = 0; i < pieces; i++) { const o = first + 2 * i; this.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  }
  build() {
    const geometry = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['sway', 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    if (this.own) geometry.setAttribute('rooted', new THREE.Float32BufferAttribute(this.rooted, 3))
    geometry.setIndex(this.index)
    return geometry
  }
}

const QUARTERS = [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], COLUMNS = [0, 1, 2, 3].map(q => [q / 4, 0, 0.25, 1])
const KINDS = [
  { seed: 1, tall: 23, crown: 0.42, reach: 4.6, limbs: 34, ridges: 7, swell: 2.0, moss: 74, fronds: 8 },
  { seed: 2, tall: 20, crown: 0.36, reach: 4.0, limbs: 32, ridges: 6, swell: 1.7, moss: 58, fronds: 8 },
  { seed: 3, tall: 25, crown: 0.50, reach: 5.4, limbs: 32, ridges: 8, swell: 2.2, moss: 90, fronds: 8, flat: true },
  { seed: 4, tall: 17, crown: 0.30, reach: 3.4, limbs: 32, ridges: 6, swell: 1.6, moss: 40, fronds: 8 },
  { seed: 5, tall: 13, crown: 0.45, reach: 1.9, limbs: 11, ridges: 6, swell: 1.6, moss: 22, fronds: 0, dead: true },
  { seed: 6, tall: 14, crown: 0.28, reach: 4.4, limbs: 26, ridges: 3, swell: 0.7, moss: 26, fronds: 8, broad: true },
  { seed: 7, tall: 11, crown: 0.22, reach: 3.9, limbs: 24, ridges: 3, swell: 0.6, moss: 14, fronds: 8, broad: true },
]

/** the same shapes in no particular order, so that the first part of them stands for the whole */
function shuffled(index, each, random) {
  const order = Array.from({ length: index.length / each }, (_, k) => [random(), k]).sort(([a], [b]) => a - b)
  return order.flatMap(([, k]) => index.slice(k * each, (k + 1) * each))
}

/** a whole tree, from two metres below the water to its top */
export function growTree(k) {
  const { seed, tall, crown, reach, limbs, ridges, swell, moss, fronds, flat, dead, broad } = KINDS[k], random = chance(500 + seed), wood = new Shape(), sturdy = wood.index, twiglets = [], leaves = new Shape(), hanging = new Shape(), thick = TRUNK[k]
  const heights = [-2, -1, -0.4, 0, 0.25, 0.5, 0.8, 1.2, 1.7, 2.3, 3.2, 4.5, 6.5, 9, 12, 15, 18, 21, 24].filter(h => h < tall - 1).concat(tall), lean = [0.5 * (random() - 0.5), 0.5 * (random() - 0.5)], phase = TAU * random()
  const middle = h => v3((lean[0] * h + 0.35 * Math.sin(h * 0.33 + phase)) * h / tall, h, (lean[1] * h + 0.35 * Math.cos(h * 0.29 + phase)) * h / tall)
  const girth = h => thick * (1 - 0.90 * Math.max(h, 0) / tall) ** 0.75 * (1 + swell * Math.exp(-Math.max(h + 0.4, 0) / 1.25)) * (dead && h > tall * 0.9 ? 0.7 : 1)
  const give = h => 0.10 * (Math.max(h, 0) / 20) ** 2
  wood.tube(heights.map(middle), heights.map(girth), 40, {
    around: Math.max(Math.round(thick * 4.5), 1), along: 0.28, gives: i => give(heights[i]),
    flutes: (a, i) => { const deep = 0.34 * Math.exp(-Math.max(heights[i], 0) / 2.0) * (broad ? 0.6 : 1); return 1 + deep * (Math.abs(Math.cos(ridges * a / 2 + phase + 0.5 * Math.sin(2 * a))) ** 0.7 * 1.7 - 1.05) + 0.035 * Math.sin(3 * a + phase) },
  })
  const heart = middle(tall * (crown + 1) / 2)
  for (let n = 0; n < limbs; n++) {
    const t = (n + random()) / limbs, h = tall * lerp(crown, 0.985, t), a = 2.39996 * n + 0.6 * random(), long = reach * (flat ? 0.55 + 0.6 * t : (1 - t) ** 0.55 * 0.95 + 0.18) * (0.65 + 0.55 * random()), rise = (broad ? 0.75 : 0.18) + 0.35 * t * (flat ? 0.5 : 1), from = middle(h), path = [], radii = [], r0 = Math.min(girth(h) * 0.55, 0.028 * long + 0.018)
    for (let i = 0; i <= 6; i++) {
      const s = i / 6, turn = a + 0.5 * Math.sin(3 * s + n) * s, bow = broad ? 0.1 : -0.30
      path.push(v3(from.x + Math.cos(turn) * long * s, from.y + long * (rise * s + bow * s * s) + 0.10 * Math.sin(9 * s + n), from.z + Math.sin(turn) * long * s))
      radii.push(r0 * (1 - 0.82 * s) + 0.006)
    }
    wood.tube(path, radii, 6, { along: 0.5, phase: a, gives: i => give(h) + 0.05 * (i / 6) ** 2 })
    const on = s => { const i = Math.min(Math.floor(s * 6), 5); return path[i].clone().lerp(path[i + 1], s * 6 - i) }
    const twigs = dead ? 2 : Math.round(3 + 1.5 * long)
    for (let m = 0; m < twigs; m++) {
      const s = 0.22 + 0.78 * (m + random()) / twigs, start = on(s), side = m % 2 ? 1 : -1, ta = a + side * (0.5 + 0.7 * random()), reach_ = long * 0.34 * (1.15 - 0.6 * s) + 0.35, tip = start.clone().add(v3(Math.cos(ta) * reach_, reach_ * (0.10 + 0.30 * random()), Math.sin(ta) * reach_))
      wood.index = twiglets
      wood.tube([start, tip], [r0 * 0.30 * (1.1 - s) + 0.009, 0.004], 3, { along: 0.5, phase: ta, gives: i => give(h) + 0.05 * s * s + 0.02 * i })
      wood.index = sturdy
      for (let c = 0; c < fronds; c++) {
        const at = start.clone().lerp(tip, 0.10 + 0.90 * c / Math.max(fronds - 1, 1)), fa = ta + (random() - 0.5) * 3.4, way = v3(Math.cos(fa), (broad ? 0.25 : -0.05) + 0.6 * (random() - 0.4), Math.sin(fa)).normalize(), size = (broad ? 1.05 : 1.15) * (0.75 + 0.5 * random())
        const tilt = v3(-Math.sin(fa), 0.9 * (random() - 0.5), Math.cos(fa)).normalize(), normal = at.clone().sub(heart).multiply(v3(1 / reach, 1.4 / (tall * (1 - crown)), 1 / reach)).add(v3(0.25 * (random() - 0.5), 0.45, 0.25 * (random() - 0.5))).normalize()
        leaves.card(at, way, tilt, size, size * 0.92, QUARTERS[Math.floor(4 * random())], normal, { bend: 0.16 * size, gives: 1, phase: TAU * random() })
      }
    }
    for (let m = 0; m < moss / limbs * (1.5 - t) * 1.3 + random() - 0.5; m++) {
      const at = on(0.12 + 0.8 * random()), ma = TAU * random(), fall = (0.7 + 2.3 * random() ** 1.6) * (0.65 + 0.35 * thick / 0.6), across = v3(Math.cos(ma), 0, Math.sin(ma)), normal = v3(at.x - from.x, 0.6, at.z - from.z).normalize(), cell = COLUMNS[Math.floor(4 * random())], beat = TAU * random()
      const down = v3(0.04 * (random() - 0.5), -1, 0.04 * (random() - 0.5)), flipped = [cell[0], 1, cell[2], -1]
      for (const spin of [0, 1.3]) hanging.card(at, down, across.clone().applyAxisAngle(UP, spin), fall, 0.30 + 0.20 * fall, flipped, normal, { gives: 1.4, phase: beat, pieces: 4 })
    }
  }
  wood.index = sturdy.concat(twiglets)
  leaves.index = shuffled(leaves.index, 6, random)
  const timber = wood.build()
  timber.userData.sturdy = sturdy.length
  return { wood: timber, leaves: fronds ? leaves.build() : null, moss: hanging.build(), tall, crown, reach, thick, wide: Math.max(reach, 3) * 1.35, broad: Boolean(broad) }
}

export function growKnee(k) {
  const random = chance(60 + k), shape = new Shape(), phase = TAU * random(), heights = [-0.9, -0.3, 0, 0.12, 0.28, 0.5, 0.72, 0.88, 0.97, 1.0], girths = [0.40, 0.34, 0.27, 0.22, 0.165, 0.125, 0.105, 0.085, 0.05, 0.005]
  shape.tube(heights.map(h => v3(0.05 * Math.sin(3 * h + phase), h, 0.05 * Math.cos(2.4 * h + phase))), girths, 14, { around: 1, along: 0.6, flutes: (a, i) => 1 + 0.24 * (1 - heights[i]) * Math.cos((2 + k) * a + phase) + 0.08 * Math.sin(5 * a + 4 * heights[i]) })
  return shape.build()
}

export function growLog() {
  const shape = new Shape(), random = chance(8), path = [], radii = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    path.push(v3(-3.2 + 6.4 * t, 0.04 + 0.11 * Math.sin(2.2 * t) - 0.2 * t * t, 0.22 * Math.sin(3 * t)))
    radii.push(i === 0 || i === 12 ? 0.02 : 0.235 - 0.10 * t)
  }
  path[0].x += 0.10
  path[12].x -= 0.08
  shape.tube(path, radii, 16, { around: 2, along: 0.4, flutes: a => 1 + 0.06 * Math.sin(3 * a + 1) })
  for (let k = 0; k < 4; k++) {
    const at = path[3 + 2 * k], a = 0.5 + 0.9 * k, long = 0.35 + 0.9 * random()
    shape.tube([at, v3(at.x + 0.3 * long, at.y + long * 0.7 * Math.sin(a), at.z + long * 0.6 * Math.cos(a)), v3(at.x + 0.7 * long, at.y + long * Math.sin(a), at.z + long * Math.cos(a))], [0.055, 0.035, 0.012], 7, { along: 0.6 })
  }
  return shape.build()
}

/** a clump of saw grass, or of cat's-tails with their brown heads */
export function growReeds(kind) {
  const shape = new Shape(), random = chance(200 + kind), count = kind ? 14 : 26, p = v3(), n = v3()
  for (let b = 0; b < count; b++) {
    const a = TAU * random(), out = 0.32 * Math.sqrt(random()), root = v3(out * Math.cos(a), -0.45, out * Math.sin(a)), tall = (kind ? 1.75 : 1.35) * (0.6 + 0.55 * random()), lean = (kind ? 0.14 : 0.42) * (0.3 + random()), way = a + (random() - 0.5) * 1.6, wide = (kind ? 0.013 : 0.0085) * (0.8 + 0.5 * random()), turn = way + 1.2 + 0.8 * random(), first = shape.count, steps = 4, tone = random(), beat = 0.8 * random(), broken = random() < 0.13 ? 0.45 + 0.3 * random() : 2
    shape.plant(root.x, root.z, 0)
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, bowed = lean * tall * t * t + Math.max(t - broken, 0) * tall * 0.8, up = t * tall * (1 - 0.35 * lean * t) - 1.5 * Math.max(t - broken, 0) * tall * 0.9
      for (const s of [-1, 1]) {
        p.set(root.x + Math.cos(way) * bowed + s * Math.cos(turn) * wide * (1 - t ** 2.2), root.y + up + 0.45 * Math.min(4 * t, 1), root.z + Math.sin(way) * bowed + s * Math.sin(turn) * wide * (1 - t ** 2.2))
        n.set(-Math.sin(turn) * 0.7 + 0.5 * s * Math.cos(turn), 0.75, Math.cos(turn) * 0.7 + 0.5 * s * Math.sin(turn)).normalize()
        shape.corner(p, n, tone, t, t * t * 1.4, beat)
      }
      if (i) { const o = first + 2 * i - 2; shape.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    }
    if (kind && b < 4) {
      const top = tall * 1.12, x = root.x * 0.6, z = root.z * 0.6, tilt = 0.10 * (random() - 0.5), at = h => v3(x + tilt * h, h, z + tilt * h * 0.5)
      shape.plant(x, z, 0.02)
      shape.tube([at(-0.4), at(top)], [0.006, 0.004], 5, { around: 0, gives: i => i * 1.2, phase: beat })
      const from = shape.count
      shape.tube([at(top - 0.42), at(top - 0.405), at(top - 0.22), at(top - 0.215)], [0.004, 0.0145, 0.0145, 0.004], 9, { around: 0, gives: () => 1, phase: beat })
      for (let o = from; o < shape.count; o++) shape.uv[2 * o] = 3
    }
  }
  return shape.build()
}

export function growFern() {
  const shape = new Shape(), random = chance(31)
  for (let k = 0; k < 11; k++) {
    const a = TAU * (k + 0.6 * random()) / 11, long = 0.75 + 0.4 * random(), rise = 0.75 + 0.4 * random(), first = shape.count
    for (let i = 0; i <= 5; i++) {
      const t = i / 5, out = long * t * (0.45 + 0.55 * t), up = long * (rise * t - 0.75 * t * t), slope = Math.atan2(rise - 1.5 * t, 0.45 + 1.1 * t)
      for (const s of [-1, 1]) shape.corner(v3(Math.cos(a) * out - Math.sin(a) * s * 0.17 * long, up + 0.02, Math.sin(a) * out + Math.cos(a) * s * 0.17 * long), v3(-Math.cos(a) * Math.sin(slope), Math.cos(slope) + 0.3, -Math.sin(a) * Math.sin(slope)).normalize(), (s + 1) / 2, 1 - t, t * 0.6, a)
      if (i) { const o = first + 2 * i - 2; shape.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    }
  }
  return shape.build()
}

/** a few round pads lying on the water, some with a lifted rim; the second kind has a white flower among them. `plain` pads are for further away */
export function growLilies(kind, plain = false) {
  const shape = new Shape(), random = chance(300 + kind), SPOKES = plain ? 11 : 22, rings = plain ? [[3, 1]] : [[1, 0.6], [2, 0.95], [3, 1]]
  for (let k = 0; k < (kind ? 3 : 4); k++) {
    const a = TAU * k / 4 + random(), away = k ? 0.33 + 0.14 * random() : 0, x = away * Math.cos(a), z = away * Math.sin(a), r = 0.12 + 0.09 * random(), facing = TAU * random(), first = shape.count, tone = random(), lifted = random() < 0.3 ? 0.035 : 0.004, high = 0.006 + 0.004 * k
    shape.plant(x, z, r)
    for (let i = 0; i <= SPOKES; i++) shape.corner(v3(x, high, z), UP, tone, 0, 0, i / SPOKES)
    for (const [ring, share] of rings) for (let i = 0; i <= SPOKES; i++) {
      const b = facing + 0.13 + (TAU - 0.26) * i / SPOKES, rr = r * share * (1 + 0.025 * Math.sin(5 * b + k)), rim = ring === 1 ? 0 : lifted * (0.5 + 0.5 * Math.sin(b * 2 + k)) * (ring === 2 ? 0.6 : 1) + 0.002 * Math.sin(9 * b)
      shape.corner(v3(x + rr * Math.cos(b), high + rim, z + rr * Math.sin(b)), v3(-0.35 * rim / 0.035 * Math.cos(b), 1, -0.35 * rim / 0.035 * Math.sin(b)).normalize(), tone, share, 0, i / SPOKES)
    }
    for (let i = 0; i < SPOKES; i++) {
      shape.index.push(first + i, first + SPOKES + 2 + i, first + SPOKES + 1 + i)
      for (let ring = 1; ring < rings.length; ring++) { const o = first + ring * (SPOKES + 1) + i, up = o + SPOKES + 1; shape.index.push(o, o + 1, up, o + 1, up + 1, up) }
    }
  }
  shape.plant(0.22, 0.18, 0.09)
  if (kind) for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 9; i++) {
    const a = TAU * (i + ring / 3) / 9, out = [0.085, 0.066, 0.043][ring], up = [0.028, 0.055, 0.070][ring], first = shape.count, c = Math.cos(a), s = Math.sin(a)
    for (const [t, w] of [[0.1, 0.006], [0.5, 0.017], [0.8, 0.013], [1, 0.001]]) for (const e of [-1, 1]) shape.corner(v3(0.22 + c * out * t - s * w * e, 0.03 + up * t * t + 0.012 * t, 0.18 + s * out * t + c * w * e), v3(-c * 0.5, 0.8, -s * 0.5).normalize(), 5, t)
    for (let j = 0; j < 3; j++) { const o = first + 2 * j; shape.index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
  }
  return shape.build()
}
