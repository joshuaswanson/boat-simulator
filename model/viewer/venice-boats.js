import * as THREE from 'three'
import { AFLOAT, CLOTH, COVER, HUED, METAL, Pile, VARNISHED, WOOD } from './masonry.js'

const { cos, sin, PI, max, min, hypot, sqrt, abs, sign, round, floor } = Math, { lerp, clamp, smoothstep } = THREE.MathUtils
const WHITE = [1, 1, 1], ROPE = [0.40, 0.33, 0.22], GALVANISED = [0.36, 0.37, 0.37], RUBBER = [0.022, 0.022, 0.024]
const PINE = [0.33, 0.185, 0.085], LARCH = [0.24, 0.118, 0.050], MAHOGANY = [0.20, 0.070, 0.026], BARE = [0.34, 0.27, 0.185]
/** the inside of a boat lies above the water she floats in, however she rocks */
const DRY = 0.085
const share = (k, many, from = 0, to = 1) => from + (to - from) * k / many, along = (many, from, to, place) => Array.from({ length: many + 1 }, (_, k) => place(share(k, many, from, to)))

/** a pile whose newest pieces can be darkened where little light finds its way */
class Craft extends Pile {
  mark = AFLOAT
  as(kind, colour, mark = AFLOAT, seed = 0.3) { this.mark = mark; return this.of(kind, colour, seed) }
  /** a smooth sheet that is seen from the side `facing` points to */
  skin(rows, facing) {
    const j = max((rows.length >> 1) - 1, 0), i = max((rows[0].length >> 1) - 1, 0), a = rows[j][i], b = rows[j][i + 1], c = rows[j + 1][i], u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k])
    const out = (u[1] * v[2] - u[2] * v[1]) * facing[0] + (u[2] * v[0] - u[0] * v[2]) * facing[1] + (u[0] * v[1] - u[1] * v[0]) * facing[2]
    return this.sheet(out > 0 ? rows : [...rows].reverse())
  }
  /** a moulding of one outline drawn along a line; the outline is given as [out, up] and goes round anticlockwise seen from its far end */
  drawn(line, outline, aside = 1) {
    return this.sheet([...outline, outline[0]].map(([out, up]) => line.map(([x, y, z]) => [x, y + up, z + aside * out]))[aside > 0 ? 'reverse' : 'slice']())
  }
  shaded(light, draw) {
    const first = this.position.length / 3
    draw()
    for (let k = first; k < this.position.length / 3; k++) {
      const lit = light(this.position[3 * k], this.position[3 * k + 1], this.position[3 * k + 2])
      for (let c = 0; c < 3; c++) this.tint[4 * k + c] *= lit
    }
    return this
  }
  /** a sawn board with eased edges, its grain running from `a` to `b`; `side` points across it and it is as thick upward as `thick` */
  board(a, b, side, thick, ease = 0.006) {
    const wide = hypot(...side), n = side.map(v => v / wide), run = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = hypot(...run), r = run.map(v => v / long), up = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]].map((v, _, all) => v * sign(all[1] || 1)), w = wide / 2, t = thick / 2, e = min(ease, t * 0.8)
    const outline = [[-w + e, t], [w - e, t], [w, t - e], [w, -t + e], [w - e, -t], [-w + e, -t], [-w, -t + e], [-w, t - e]], at = (p, [s, h]) => [0, 1, 2].map(k => p[k] + n[k] * s + up[k] * h)
    outline.forEach((p, k) => { const q = outline[(k + 1) % 8], middle = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; this.skin([[at(a, p), at(b, p)], [at(a, q), at(b, q)]], [0, 1, 2].map(i => n[i] * middle[0] / w + up[i] * middle[1] / t)) })
    for (const [end, way] of [[a, -1], [b, 1]]) this.skin([[at(end, [-w, -t]), at(end, [w, -t])], [at(end, [-w, t]), at(end, [w, t])]], r.map(v => v * way))
    return this
  }
  /** something round that follows a line */
  hose(line, thick, sides = 8) {
    const up = new THREE.Vector3(), over = new THREE.Vector3(), run = new THREE.Vector3()
    const rings = line.map((p, k) => {
      const q = line[min(k + 1, line.length - 1)], o = line[max(k - 1, 0)], r = typeof thick === 'function' ? thick(k / (line.length - 1)) : thick
      run.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize()
      over.set(0, 1, 0)
      if (abs(run.y) > 0.95) over.set(1, 0, 0)
      up.crossVectors(run, over).normalize()
      over.crossVectors(up, run)
      return Array.from({ length: sides + 1 }, (_, i) => { const a = 2 * PI * i / sides; return [p[0] + r * (cos(a) * up.x + sin(a) * over.x), p[1] + r * (cos(a) * up.y + sin(a) * over.y), p[2] + r * (cos(a) * up.z + sin(a) * over.z)] })
    })
    return this.sheet(Array.from({ length: sides + 1 }, (_, i) => rings.map(ring => ring[i])))
  }
}

/** Lines of a boat, from 0 at her stern to 1 at her stem: half her breadth at the rail and along the chine, the height of both, and how far aft of the rail the chine lies. */
function lines({ aft, long, breadth, chine, sheer, keel, rake, round: rounded = 0.02 }) {
  const side = (t, s, inset = 0) => {
    const b = max(breadth(t) - inset, 0.004), c = max(breadth(t) * chine(t) - inset, 0.003), low = keel(t) + inset * 0.7
    return [aft + long * t - rake(t) * (1 - s) ** 1.3, lerp(low, sheer(t), s), lerp(c, b, s) + rounded * sin(PI * s) * min(b / 0.3, 1)]
  }
  /** the place on her inner side at one height */
  const level = (t, y, inset) => side(t, clamp((y - keel(t) - inset * 0.7) / (sheer(t) - keel(t) - inset * 0.7), 0, 1), inset)
  return { side, level, sheer, long, aft, at: x => (x - aft) / long }
}
const flip = ([x, y, z], way) => [x, y, way * z]
const THICK = 0.024

function planking(craft, { side, level, sheer }, fine, { hull, hullMark, inner, transom, open: [from, to] }) {
  const many = fine ? 56 : 20, up = fine ? 8 : 3
  craft.as(WOOD, hull, hullMark, 0.3)
  for (const way of [1, -1]) {
    craft.skin(along(up, 0, 1, s => along(many, 0, 1, t => flip(side(t, s), way))), [0, -0.3, way])
    craft.skin([along(many, 0, 1, t => flip(side(t, 0), way)), along(many, 0, 1, t => { const [x, y] = side(t, 0); return [x, y, 0] })], [0, -1, 0])
  }
  craft.as(WOOD, transom.colour, transom.mark, 0.5).skin([1, -1].map(way => along(4, 0, 1, s => flip(side(0, s), way))), [-1, 0, 0])
  const deep = y => t => smoothstep(y, DRY - 0.05, sheer(t)), light = (x, y) => 0.42 + 0.58 * deep(y)(clamp(x, 0, 1) || 0.3)
  craft.as(WOOD, inner.colour, inner.mark, 0.6).shaded(light, () => {
    for (const way of [1, -1]) craft.skin(along(fine ? 5 : 2, 0, 1, s => along(many, from, to, t => flip(level(t, lerp(DRY - 0.012, sheer(t), s), THICK), way))), [0, 0.2, -way])
    craft.skin([1, -1].map(way => along(6, 0, 1, s => { const [x, y, z] = level(0.004, lerp(DRY - 0.012, sheer(0), s), THICK); return [x + 0.03, y, way * z] })), [1, 0, 0])
  })
  craft.as(WOOD, [0.10, 0.075, 0.050], AFLOAT, 0.1).skin([1, -1].map(way => along(many, 0.004, to, t => flip(level(t, DRY - 0.012, THICK), way))), [0, 1, 0])
}

/** grown frames up both sides and across the floor */
function ribs(craft, { level, sheer, at }, places, colour, mark, thick = 0.032, stands = 0.036) {
  for (const [k, x] of places.entries()) {
    const t = at(x), top = sheer(t) - 0.012, foot = DRY + 0.006, half = thick / 2 / 1
    craft.as(WOOD, colour.map(v => v * (0.88 + 0.24 * ((k * 0.618) % 1))), mark, (k * 0.37) % 1).shaded((_, y) => 0.55 + 0.45 * smoothstep(y, foot, top), () => {
      for (const way of [1, -1]) {
        const line = (inset, off) => along(5, 0, 1, s => { const [px, y, z] = level(at(x + off), lerp(foot, top, s), inset + 0.012 * (1 - s) * (inset > THICK ? 1 : 0)); return [x + off + 0 * px, y, way * z] })
        const [a, b, c, d] = [line(THICK, -half), line(THICK + stands, -half), line(THICK + stands, half), line(THICK, half)]
        craft.skin([a, b], [-1, 0, 0]).skin([b, c], [0, 0.2, -way]).skin([c, d], [1, 0, 0])
      }
      const reach = level(t, foot, THICK)[2]
      craft.board([x, foot + 0.010, -reach], [x, foot + 0.010, reach], [thick, 0, 0], 0.030, 0.005)
    })
  }
}
/** loose boards laid between the frames */
function flooring(craft, { level, at }, places, colour, mark, shades, wide = 0.145) {
  for (let k = 0; k < places.length - 1; k++) {
    const x0 = places[k] + 0.022, x1 = places[k + 1] - 0.022, reach = min(level(at(x0), DRY, THICK)[2], level(at(x1), DRY, THICK)[2]) - 0.03, many = max(floor(2 * reach / wide), 1), each = 2 * reach / many
    if (reach < 0.08) continue
    for (let i = 0; i < many; i++) {
      const z = -reach + (i + 0.5) * each, own = (k * 7 + i * 3) * 0.618 % 1, worn = 1 - 0.25 * abs(z) / reach
      craft.as(WOOD, colour.map(v => v * (0.78 + 0.34 * own) * worn), mark, own).shaded(shades, () => craft.board([x0, DRY + 0.004, z], [x1, DRY + 0.004, z], [0, 0, each - 0.007], 0.018, 0.003))
    }
  }
}

const RAIL = [[-0.045, 0.000], [-0.045, 0.018], [-0.038, 0.026], [0.018, 0.026], [0.026, 0.018], [0.026, -0.010], [0.018, -0.018], [-0.038, -0.018]]
const STRAKE = [[-0.004, -0.018], [0.012, -0.016], [0.020, -0.006], [0.020, 0.006], [0.012, 0.016], [-0.004, 0.018]]
function rails(craft, { side }, fine, rail, strake) {
  const many = fine ? 60 : 22
  for (const way of [1, -1]) {
    craft.as(WOOD, rail.colour, rail.mark, 0.8).drawn(along(many, 0, 1, t => flip(side(t, 1), way)), RAIL, way)
    if (strake) craft.as(WOOD, strake.colour, strake.mark, 0.4).drawn(along(many, 0, 1, t => flip(side(t, strake.at), way)), STRAKE, way)
  }
}

/** a deck of narrow planks between the rails, crowned so that water runs off, closed below its open end by a carved beam */
function deck(craft, { side, sheer }, from, to, fine, colour, mark, { crown = 0.045, planks = 7, beam = colour, faces = 1 } = {}) {
  const many = fine ? 16 : 6, at = (t, v) => { const [x, y, z] = side(t, 1, 0.03); return [x, y + 0.004 + crown * (1 - v * v) * min(z / 0.3, 1), v * z] }
  for (let k = 0; k < planks; k++) {
    const own = (k * 0.618 + from) % 1, v0 = share(k, planks, -1, 1), v1 = share(k + 1, planks, -1, 1), gap = 0.010 / planks * 2
    craft.as(WOOD, colour.map(v => v * (0.80 + 0.36 * own)), mark, own).skin([v0 + gap, v1 - gap].map(v => along(many, from, to, t => at(t, v))), [0, 1, 0])
  }
  craft.as(WOOD, [0.03, 0.022, 0.016], AFLOAT, 0.1).skin([-1, 1].map(v => along(many, from, to, t => { const [x, y, z] = at(t, v); return [x, y - 0.004, z] })), [0, 1, 0])
  craft.skin(along(8, -1, 1, v => along(many, from, to, t => { const [x, y, z] = at(t, v); return [x, y - 0.020, z] })), [0, -1, 0])
  const end = faces > 0 ? from : to, low = sheer(end) - 0.055, edge = off => [[1, 0.014], [0, 0]].map(([top]) => along(12, -1, 1, v => { const [x, y, z] = at(end, v); return [x - off, top ? y + 0.012 : low + 0.018 * (1 - v * v), z] }))
  craft.as(WOOD, beam, mark, 0.7).skin(edge(faces * 0.022), [-faces, 0, 0]).skin(edge(-faces * 0.010), [faces, 0, 0])
  const [front, back] = [edge(faces * 0.022), edge(-faces * 0.010)]
  craft.skin([front[0], back[0]], [0, 1, 0]).skin([front[1], back[1]], [0, -1, 0])
}

function thwart(craft, { level, at }, x, y, wide, colour, mark, seed) {
  const reach = level(at(x), y, THICK)[2] - 0.004
  craft.as(WOOD, colour, mark, seed).board([x, y, -reach], [x, y, reach], [wide, 0, 0], 0.030, 0.008)
  craft.as(WOOD, colour.map(v => v * 0.7), mark, seed)
  for (const way of [1, -1]) craft.board([x - wide * 0.8, y - 0.032, way * (reach - 0.014)], [x + wide * 0.8, y - 0.032, way * (reach - 0.014)], [0, 0, 0.026], 0.034, 0.005)
}

/** an oar from its grip to the tip of its long narrow blade */
function oar(craft, a, b, colour) {
  const run = b.map((v, k) => v - a[k]), at = s => a.map((v, k) => v + run[k] * s), BLADE = 0.66
  craft.as(WOOD, colour, VARNISHED, 0.4).hose(along(10, 0, BLADE + 0.03, at), s => 0.016 + 0.009 * sin(PI * min(s * 1.2, 1)) * s, 10)
  const flat = [-1, -0.5, 0, 0.5, 1], width = s => 0.022 + 0.058 * smoothstep(s, 0, 0.35), deep = (s, v) => 0.004 + 0.016 * (1 - s) * (1 - v * v)
  for (const face of [1, -1]) craft.skin(flat.map(v => along(12, 0, 1, s => { const [x, y, z] = at(lerp(BLADE, 1, s)); return [x, y + face * deep(s, v), z + v * width(s) * (s > 0.94 ? sqrt(max(1 - ((s - 0.94) / 0.062) ** 2, 0)) : 1)] })), [0, face, 0])
}
/** rope let down in a flat coil, its end led away */
function coil(craft, x, y, z, turns, r, lead) {
  const steps = 24 * turns, line = Array.from({ length: steps + 1 }, (_, k) => { const a = 2 * PI * k / 24, wound = k / steps * 2, out = r * (wound < 1 ? 1 - 0.66 * wound : 0.38 + 0.56 * (wound - 1)) + 0.004 * sin(k * 0.71); return [x + out * cos(a), y + (wound < 1 ? 0.009 : 0.025) + 0.002 * sin(k * 1.3), z + out * sin(a)] })
  craft.as(CLOTH, ROPE).hose([...line, ...new THREE.CatmullRomCurve3([line[steps], ...lead].map(p => new THREE.Vector3(...p))).getPoints(24).slice(1).map(p => p.toArray())], 0.0085, 6)
}
/** an inflated fender hung over the side */
function fender(craft, { side, at }, x, way) {
  const [, top, z] = side(at(x), 1), out = way * (z + 0.085), hangs = top - 0.13
  craft.as(METAL, [0.62, 0.61, 0.57]).turned(x, out, [[hangs - 0.36, 0.012], [hangs - 0.35, 0.035], [hangs - 0.31, 0.062], [hangs - 0.26, 0.070], [hangs - 0.09, 0.070], [hangs - 0.04, 0.060], [hangs - 0.01, 0.032], [hangs + 0.025, 0.022]], 18)
  craft.as(CLOTH, ROPE).hose([[x, hangs + 0.015, out], [x, top - 0.02, way * (z + 0.052)], [x, top + 0.030, way * (z + 0.022)], [x, top + 0.034, way * (z - 0.03)], [x + 0.01, top - 0.03, way * (z - 0.062)]], 0.006, 6)
}
function cleat(craft, x, y, z) {
  craft.as(METAL, GALVANISED).box(x - 0.045, y - 0.004, z - 0.016, x + 0.045, y + 0.006, z + 0.016).bar([x - 0.022, y, z], [x - 0.022, y + 0.034, z], 0.008, 8).bar([x + 0.022, y, z], [x + 0.022, y + 0.034, z], 0.008, 8).hose([[x - 0.085, y + 0.044, z], [x - 0.04, y + 0.036, z], [x + 0.04, y + 0.036, z], [x + 0.085, y + 0.044, z]], 0.009, 8)
}
/** a line made fast at the stem and hanging down it into the water */
function painter(craft, { side }) {
  const [x, y] = side(0.985, 1), nose = side(1, 1)[0]
  craft.as(METAL, GALVANISED).hose(along(14, 0, 2 * PI, a => [nose - 0.10 + 0.03 * cos(a), y + 0.058 + 0.03 * sin(a), 0]), 0.0055, 7)
  craft.as(CLOTH, ROPE).hose([[x - 0.06, y + 0.045, 0.004], [x + 0.02, y + 0.050, 0.035], [x + 0.04, y + 0.010, 0.062], [x + 0.03, y - 0.18, 0.075], [x - 0.02, y - 0.42, 0.085], [x - 0.05, -0.25, 0.09]], 0.0095, 8)
}

const spaced = (from, to, apart) => along(round((to - from) / apart), from, to, x => x)

/** a sandolo: flat below, open amidships, decked forward and rowed standing */
export function sandolo(fine) {
  const craft = new Craft(), shape = lines({
    aft: -2.62, long: 5.32, chine: t => 0.70 - 0.10 * t, breadth: t => t < 0.45 ? lerp(0.40, 0.735, sin(PI / 2 * t / 0.45)) : 0.735 * max(1 - ((t - 0.45) / 0.55) ** 2.1, 0) ** 0.86 + 0.012 * t,
    sheer: t => 0.40 + 0.09 * max(1 - t / 0.4, 0) ** 2 + 0.34 * max((t - 0.42) / 0.58, 0) ** 2.1, keel: t => -0.10 + 0.10 * max(1 - t / 0.35, 0) ** 2 + 0.30 * max((t - 0.55) / 0.45, 0) ** 2, rake: t => 0.62 * smoothstep(t, 0.55, 1) ** 2 + 0.16 * max(1 - t / 0.2, 0),
  })
  const FORE = 0.66, frames = spaced(-2.30, shape.aft + shape.long * FORE + 0.02, 0.36)
  planking(craft, shape, fine, { hull: WHITE, hullMark: HUED, inner: { colour: LARCH, mark: VARNISHED }, transom: { colour: WHITE, mark: HUED }, open: [0.004, 1] })
  if (fine) ribs(craft, shape, frames, LARCH.map(v => v * 0.9), VARNISHED)
  flooring(craft, shape, fine ? frames : [frames[0], frames[frames.length - 1]], PINE, AFLOAT, (x, _, z) => 1 - 0.45 * smoothstep(x, 0.55, 0.95) - 0.22 * smoothstep(abs(z), 0.25, 0.6) - 0.25 * smoothstep(0.17 - abs(x + 0.12), 0, 0.17))
  deck(craft, shape, FORE, 0.992, fine, PINE, VARNISHED, { beam: MAHOGANY, planks: 8 })
  deck(craft, shape, 0.006, 0.10, fine, PINE, VARNISHED, { beam: MAHOGANY, planks: 6, faces: -1, crown: 0.02 })
  rails(craft, shape, fine, { colour: MAHOGANY, mark: VARNISHED }, { colour: MAHOGANY, mark: VARNISHED, at: 0.80 })
  thwart(craft, shape, -0.12, 0.315, 0.19, PINE, VARNISHED, 0.2)
  thwart(craft, shape, -1.62, 0.300, 0.21, PINE, VARNISHED, 0.7)
  if (!fine) return craft
  oar(craft, [-2.30, 0.41, -0.10], [1.55, 0.345, -0.24], PINE)
  oar(craft, [-2.22, 0.41, -0.22], [1.66, 0.345, -0.34], PINE.map(v => v * 0.86))
  for (const [x, way] of [[-1.28, 1], [0.62, -1]]) rowlock(craft, shape, x, way)
  painter(craft, shape)
  coil(craft, 0.35, DRY + 0.014, 0.16, 6, 0.15, [[0.52, DRY + 0.02, 0.22], [0.66, DRY + 0.02, 0.10], [0.86, DRY + 0.03, 0.05]])
  craft.as(METAL, [0.030, 0.085, 0.16]).turned(-0.72, 0.24, [[DRY + 0.012, 0.0], [DRY + 0.014, 0.085], [DRY + 0.20, 0.108], [DRY + 0.212, 0.114], [DRY + 0.218, 0.108], [DRY + 0.205, 0.102], [DRY + 0.030, 0.080], [DRY + 0.028, 0.0]], 26)
  craft.as(METAL, GALVANISED).hose(along(12, 0, PI, a => [-0.72 + 0.112 * cos(a), DRY + 0.205 - 0.05 * sin(a), 0.24 + 0.115 * sin(a)]), 0.003, 6)
  fender(craft, shape, -0.55, -1)
  return craft
}
/** a forcola, the crooked walnut crutch an oar is worked in, stepped in its block on the rail */
function rowlock(craft, { side, at }, x, way) {
  const [, y, z] = side(at(x), 1), zi = way * (z - 0.055)
  craft.as(WOOD, MAHOGANY, VARNISHED, 0.6).board([x - 0.13, y + 0.005, zi], [x + 0.13, y + 0.005, zi], [0, 0, 0.07], 0.075, 0.012)
  const line = [[0, -0.05], [0.005, 0.06], [-0.012, 0.16], [0.012, 0.24], [0.035, 0.30]], curve = new THREE.CatmullRomCurve3(line.map(([a, h]) => new THREE.Vector3(x + a, y + h, zi))), at_ = s => curve.getPoint(s).toArray()
  craft.as(WOOD, [0.17, 0.082, 0.036], VARNISHED, 0.9).hose(along(16, 0, 1, at_), s => 0.034 - 0.010 * sin(PI * s) - 0.012 * s ** 6, 12)
  craft.hose(along(8, 0, 1, s => [x - 0.012 - 0.075 * s, y + 0.155 + 0.035 * s + 0.05 * s * s, zi]), s => 0.022 * sqrt(max(1.02 - s ** 3, 0.01)), 10)
}

function cowl(x0) {
  const rows = [[0.44, 0.84], [0.455, 0.94], [0.52, 0.99], [0.62, 1], [0.78, 0.985], [0.89, 0.93], [0.96, 0.82], [1.00, 0.64], [1.02, 0.40], [1.028, 0.01]]
  return rows.map(([y, r]) => Array.from({ length: 37 }, (_, i) => { const a = 2 * PI * i / 36, c = cos(a), s = sin(a), square = (c ** 4 + s ** 4) ** -0.25; return [x0 + 0.215 * r * square * c - 0.05 * smoothstep(y, 0.7, 1.03), y, -0.155 * r * square * s] }))
}
/** an outboard clamped to the transom, tilted down with its leg in the water */
function outboard(craft, x) {
  craft.as(METAL, [0.030, 0.031, 0.034]).sheet(cowl(x)).sheet([[0.36, 0.55], [0.42, 0.80], [0.44, 0.84]].map(([y, r]) => Array.from({ length: 25 }, (_, i) => { const a = 2 * PI * i / 24; return [x + 0.21 * r * cos(a), y, -0.15 * r * sin(a)] })))
  craft.as(METAL, [0.50, 0.50, 0.49]).sheet([[0.605, 1.004], [0.655, 1.004]].map(([y, r]) => Array.from({ length: 37 }, (_, i) => { const a = 2 * PI * i / 36, c = cos(a), s = sin(a), square = (c ** 4 + s ** 4) ** -0.25; return [x + 0.215 * r * square * c, y, -0.155 * r * square * s] })))
  craft.as(METAL, [0.05, 0.052, 0.056])
  const leg = [[0.38, 0.085, 0.055], [0.10, 0.075, 0.040], [-0.18, 0.095, 0.032], [-0.42, 0.075, 0.026]]
  craft.sheet(leg.map(([y, a, b]) => Array.from({ length: 21 }, (_, i) => { const q = 2 * PI * i / 20; return [x + a * cos(q), y, -b * sin(q)] })).reverse())
  craft.box(x - 0.20, -0.205, -0.075, x + 0.09, -0.190, 0.075)
  for (const z of [-0.085, 0.085]) craft.board([x + 0.10, 0.20, z], [x + 0.10, 0.60, z], [0, 0, 0.022], 0.10, 0.006).box(x + 0.10, 0.52, z - 0.014, x + 0.30, 0.585, z + 0.014).bar([x + 0.27, 0.47, z], [x + 0.33, 0.47, z], 0.012, 8)
  craft.hose([[x + 0.18, 0.60, 0], [x + 0.36, 0.64, 0.01], [x + 0.62, 0.70, 0.03]], 0.017, 10)
  craft.as(METAL, RUBBER).hose([[x + 0.60, 0.695, 0.028], [x + 0.75, 0.735, 0.044]], 0.022, 12)
}

/** a topetta: the broad open workboat every household keeps, pushed by an outboard */
export function topetta(fine) {
  const craft = new Craft(), shape = lines({
    aft: -3.10, long: 6.28, round: 0.045, chine: t => 0.78 - 0.16 * t, breadth: t => t < 0.42 ? lerp(0.70, 0.905, sin(PI / 2 * t / 0.42)) : 0.905 * max(1 - ((t - 0.42) / 0.58) ** 2.4, 0) ** 0.80 + 0.012 * t,
    sheer: t => 0.52 + 0.04 * max(1 - t / 0.4, 0) ** 2 + 0.36 * max((t - 0.42) / 0.58, 0) ** 2, keel: t => -0.18 + 0.02 * (1 - t) + 0.34 * max((t - 0.60) / 0.40, 0) ** 2, rake: t => 0.70 * smoothstep(t, 0.60, 1) ** 2 + 0.05 * max(1 - t / 0.2, 0),
  })
  const FORE = 0.70, frames = spaced(-2.62, shape.aft + shape.long * FORE + 0.04, 0.44), CREAM = [0.52, 0.49, 0.41]
  planking(craft, shape, fine, { hull: WHITE, hullMark: HUED, inner: { colour: CREAM, mark: AFLOAT }, transom: { colour: WHITE, mark: HUED }, open: [0.004, 1] })
  if (fine) ribs(craft, shape, frames, CREAM, AFLOAT, 0.042, 0.042)
  flooring(craft, shape, fine ? frames : [frames[0], frames[frames.length - 1]], BARE, AFLOAT, (x, _, z) => 1 - 0.50 * smoothstep(x, 0.95, 1.4) - 0.25 * smoothstep(abs(z), 0.35, 0.75) - 0.30 * smoothstep(0.24 - abs(x - 0.35), 0, 0.2), 0.185)
  deck(craft, shape, FORE, 0.992, fine, LARCH, VARNISHED, { beam: MAHOGANY, planks: 9 })
  rails(craft, shape, fine, { colour: MAHOGANY, mark: VARNISHED }, { colour: [0.60, 0.58, 0.52], mark: AFLOAT, at: 0.82 })
  thwart(craft, shape, 0.35, 0.40, 0.24, LARCH, VARNISHED, 0.2)
  thwart(craft, shape, -1.95, 0.38, 0.30, LARCH, VARNISHED, 0.6)
  craft.as(WOOD, MAHOGANY, VARNISHED, 0.3).board([shape.side(0, 1)[0] + 0.02, 0.575, -0.24], [shape.side(0, 1)[0] + 0.02, 0.575, 0.24], [0.075, 0, 0], 0.06, 0.008)
  outboard(craft, -3.36)
  if (!fine) return craft
  const red = [0.36, 0.022, 0.016], x = -2.32, z = -0.30, y = DRY + 0.015
  craft.as(METAL, red).sheet([[0, 0.90], [0.012, 0.97], [0.04, 1], [0.15, 1], [0.178, 0.965], [0.192, 0.90], [0.199, 0.78], [0.200, 0.01]].map(([up, r]) => Array.from({ length: 41 }, (_, i) => { const a = 2 * PI * i / 40, c = cos(a), s = sin(a), square = (c ** 6 + s ** 6) ** (-1 / 6); return [x + 0.15 * r * square * c, y + up, z - 0.19 * r * square * s] })))
  craft.as(METAL, RUBBER).turned(x + 0.07, z - 0.08, [[y + 0.195, 0.036], [y + 0.222, 0.036], [y + 0.226, 0.030], [y + 0.226, 0.0]], 18)
  craft.hose([[x, y + 0.21, z + 0.10], [x - 0.08, y + 0.25, z + 0.15], [x - 0.24, y + 0.10, z + 0.26], [x - 0.42, y + 0.06, 0.02], [-2.98, 0.30, 0.03], [-3.02, 0.62, 0.04], [-3.22, 0.56, 0.02]], 0.009, 8)
  coil(craft, 0.92, DRY + 0.014, -0.22, 7, 0.19, [[1.05, DRY + 0.02, -0.02], [1.15, DRY + 0.02, 0.14], [1.32, DRY + 0.03, 0.10]])
  oar(craft, [-1.80, 0.44, 0.52], [1.02, 0.445, 0.44], PINE)
  painter(craft, shape)
  for (const way of [1, -1]) cleat(craft, -2.72, shape.side(shape.at(-2.72), 1)[1] + 0.028, way * (shape.side(shape.at(-2.72), 1)[2] - 0.008))
  for (const [at, way] of [[-1.35, 1], [0.70, 1], [-0.55, -1]]) fender(craft, shape, at, way)
  return craft
}

const TIED = 0.62
/** Canvas thrown over a gondola: it lies on her seats, sags where nothing holds it up, and hangs in soft folds outside her rails, where a cord draws it in. */
function canvas(craft, { side, long }, from, to, ridge, fine) {
  const reach = (to - from) * long, ties = round(reach / TIED), steps = fine ? ties * 16 : 24, across = fine ? 38 : 12, LIP = 0.74, curve = new THREE.CatmullRomCurve3(ridge.map(([s, h]) => new THREE.Vector3(s, h, 0)), false, 'centripetal'), heights = curve.getPoints(160)
  const high = s => { let i = 1; while (i < heights.length - 1 && heights[i].x < s) i++; const a = heights[i - 1], b = heights[i]; return lerp(a.y, b.y, clamp((s - a.x) / (b.x - a.x || 1), 0, 1)) }
  const at = (q, v) => {
    const s = q / steps, t = from + (to - from) * s, [x, y, z] = side(t, 1), w = abs(v), over = min(w / LIP, 1), falls = max(w - LIP, 0) / (1 - LIP), h = high(s), way = v < 0 ? 0.37 : 0, phase = s * ties + way
    const slack = 0.5 + 0.5 * cos(2 * PI * phase), sway = sin(phase * 2.3 + 1.3) * 0.5 + 0.5 * sin(phase * 5.1 + way * 9), broad = 1 - over ** 2.6, sharp = 1 - over ** 1.25, crown = lerp(sharp, broad, smoothstep(h, 0.08, 0.34))
    const hollow = -0.055 * smoothstep(h, 0.05, 0.3) * sin(PI * over) ** 2 * (0.6 + 0.4 * sway), rumple = 0.010 * sin(PI * over) * sin(phase * 4.4 + 7 * over + 2 * sway) + 0.006 * sin(PI * over) * sin(phase * 9.7 - 11 * over)
    const drop = (min(0.06 + 0.20 * z, 0.17) - 0.022 * (1 - slack) + 0.010 * sway) * falls, folds = falls * (0.006 + 0.024 * (0.5 + 0.5 * sin(phase * 13 + 3 * sway)) ** 2.5 + 0.010 * slack)
    return [x + 0.012 * falls * sin(phase * 7), y + 0.034 + h * crown + hollow + rumple - drop, sign(v) * ((z + 0.030) * over + (0.012 + folds) * falls - 0.018 * max(falls - 0.7, 0) / 0.3)]
  }
  const rows = Array.from({ length: across + 1 }, (_, i) => Array.from({ length: steps + 1 }, (_, q) => at(q, 1 - 2 * i / across))), middle = steps >> 1
  let girth = 0
  for (let i = 1; i <= across; i++) girth += hypot(...[0, 1, 2].map(k => rows[i][middle][k] - rows[i - 1][middle][k]))
  craft.as(CLOTH, WHITE, COVER, girth / 4).skin(rows, [0, 1, 0])
  if (!fine) return
  craft.as(CLOTH, [0.15, 0.13, 0.10])
  for (const v of [-1, 1]) craft.hose(along(steps, 0, steps, q => { const [x, y, z] = at(q, v); return [x, y + 0.014, z + v * 0.002] }), 0.0045, 6)
}

/** a flat piece of polished steel cut to an outline, its edges eased */
function cut(craft, outline, thick) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y))), made = new THREE.ExtrudeGeometry(shape, { depth: thick - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelOffset: -0.003, bevelSegments: 1, curveSegments: 1 }), { position, normal } = made.attributes
  for (let i = 0; i < position.count; i++) craft.index.push(craft.point([position.getX(i), position.getY(i), position.getZ(i) - thick / 2 + 0.003], [normal.getX(i), normal.getY(i), normal.getZ(i)], position.getX(i), position.getY(i)))
  made.dispose()
}
const curved = (points, many) => new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal').getPoints(many).map(({ x, y }) => [x, y])

/** a gondola laid up at her poles beneath a cover, with her steel comb at the bow */
export function gondola(fine) {
  const craft = new Craft(), BLACK = [0.0085, 0.0085, 0.0095], shape = lines({
    aft: -5.38, long: 10.62, chine: t => 0.62 - 0.12 * abs(2 * t - 1), breadth: t => 0.695 * max(1 - abs((t - 0.49) / (t < 0.49 ? 0.49 : 0.51)) ** 2.15, 0) ** 0.92 + 0.014, round: 0.03,
    sheer: t => 0.43 + 0.80 * max((0.36 - t) / 0.36, 0) ** 2.15 + 0.62 * max((t - 0.60) / 0.40, 0) ** 2.2, keel: t => -0.13 + 0.98 * max((0.34 - t) / 0.34, 0) ** 1.9 + 0.62 * max((t - 0.66) / 0.34, 0) ** 1.9, rake: t => 0.10 * smoothstep(t, 0.8, 1),
  })
  planking(craft, shape, fine, { hull: BLACK, hullMark: AFLOAT, inner: { colour: BLACK, mark: AFLOAT }, transom: { colour: BLACK, mark: AFLOAT }, open: [0.2, 0.8] })
  deck(craft, shape, 0.72, 0.996, fine, BLACK, AFLOAT, { crown: 0.055, planks: 2 })
  deck(craft, shape, 0.004, 0.26, fine, BLACK, AFLOAT, { crown: 0.055, planks: 2, faces: -1 })
  rails(craft, shape, fine, { colour: BLACK, mark: AFLOAT }, { colour: BLACK, mark: AFLOAT, at: 0.86 })
  canvas(craft, shape, 0.17, 0.86, [[0, 0.05], [0.10, 0.10], [0.24, 0.17], [0.35, 0.46], [0.42, 0.47], [0.52, 0.28], [0.66, 0.24], [0.80, 0.13], [0.92, 0.08], [1, 0.05]], fine)
  const [bx, by] = shape.side(1, 1), low = shape.side(1, 0), STEEL = [0.58, 0.59, 0.60], many = fine ? 26 : 10
  craft.as(METAL, STEEL)
  const front = curved([[low[0] - 0.42, low[1] - 0.16], [low[0] + 0.02, low[1] + 0.02], [bx + 0.09, by - 0.10], [bx + 0.13, by + 0.16], [bx + 0.15, by + 0.38]], many), crest = curved([[bx + 0.15, by + 0.38], [bx + 0.21, by + 0.50], [bx + 0.15, by + 0.63], [bx - 0.02, by + 0.67], [bx - 0.12, by + 0.60]], many)
  const back = curved([[bx - 0.12, by + 0.60], [bx - 0.05, by + 0.54], [bx - 0.005, by + 0.42], [bx - 0.01, by + 0.16], [bx - 0.03, by - 0.06], [low[0] - 0.06, low[1] + 0.06], [low[0] - 0.44, low[1] - 0.12]], many)
  cut(craft, [...front, ...crest.slice(1), ...back.slice(1)], 0.018)
  for (let k = 0; k < 6; k++) { const y = by - 0.10 + k * 0.078, x = bx + 0.085 + 0.045 * min(k / 3, 1); cut(craft, [[x, y], [x + 0.155, y + 0.006], [x + 0.160, y + 0.044], [x, y + 0.050]], 0.016) }
  cut(craft, [[bx - 0.17, by + 0.14], [bx, by + 0.12], [bx, by + 0.175], [bx - 0.17, by + 0.185]], 0.016)
  const [sx, sy] = shape.side(0, 1)
  cut(craft, [...curved([[sx + 0.40, sy - 0.12], [sx + 0.05, sy + 0.06], [sx - 0.13, sy + 0.26], [sx - 0.12, sy + 0.42], [sx - 0.03, sy + 0.44]], many), ...curved([[sx - 0.03, sy + 0.44], [sx - 0.085, sy + 0.37], [sx - 0.085, sy + 0.27], [sx + 0.08, sy + 0.09], [sx + 0.42, sy - 0.08]], many).slice(1)], 0.014)
  return craft
}
