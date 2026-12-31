import * as THREE from 'three'
import { AFLOAT, CLOTH, COVER, METAL, Pile, SPIRAL_GOLD, SPIRAL_WHITE, WOOD } from './masonry.js'
import { plan } from './venice-land.js'

const { cos, sin, PI, max, min, hypot } = Math, lerp = THREE.MathUtils.lerp
const smooth = t => t * t * (3 - 2 * t)

function post() {
  const pile = new Pile().of(WOOD, [0.30, 0.245, 0.19], 0.3)
  return pile.turned(0, 0, [[-4.5, 0.13], [-0.4, 0.13], [0.0, 0.115], [0.4, 0.125], [0.93, 0.115], [0.985, 0.10], [1.0, 0.01]], 18)
}
/** a mooring pole painted with two stripes winding round it, under a gilded knob */
function striped(colour, mark) {
  const pile = new Pile(), high = 3.6, from = 0.35, sides = 22, r = 0.085
  pile.of(WOOD, [0.30, 0.245, 0.19], 0.6).turned(0, 0, [[-4.5, 0.10], [from, r]], sides)
  pile.mark = mark
  pile.of(WOOD, colour, 0.4).turned(0, 0, [[from, r], [1.4, r], [2.5, r], [high, r]], sides)
  pile.mark = 0
  pile.of(METAL, [0.72, 0.47, 0.11]).turned(0, 0, [[high, 0.10], [high + 0.05, 0.12], [high + 0.10, 0.07], [high + 0.16, 0.12], [high + 0.27, 0.15], [high + 0.38, 0.11], [high + 0.46, 0.01]], 22)
  return pile
}

/** a hull drawn through frames: `beam`, `sheer` and `keel` say for each share of the length how wide, how high and how deep she is */
function hull(pile, { long, beam, sheer, keel, flare = 0.72 }, outside, inside, floor, fine) {
  const many = fine ? 34 : 14, frame = (k, inset) => {
    const t = k / many, x = (t - 0.5) * long, b = max(beam(t) - inset, 0.004), top = sheer(t), low = keel(t) + inset * 0.8
    return [[b, top], [b * lerp(1, flare, 0.35), lerp(top, low, 0.42)], [b * flare, lerp(top, low, 0.86)], [b * flare * 0.72, low], [0, low]].map(([z, y]) => [x, y, z])
  }
  const flip = ([x, y, z]) => [x, y, -z]
  const skin = (inset, sign) => {
    const frames = Array.from({ length: many + 1 }, (_, k) => frame(k, inset))
    for (let j = 0; j < 4; j++) for (const side of [1, -1]) {
      const rows = [j + 1, j].map(i => frames.map(f => side > 0 ? f[i] : flip(f[i])))
      pile.sheet(sign * side > 0 ? rows : rows.reverse())
    }
  }
  pile.of(WOOD, outside, 0.3)
  skin(0, 1)
  pile.of(WOOD, inside, 0.6)
  skin(0.045, -1)
  pile.of(WOOD, floor, 0.2)
  const rail = (inset, up) => Array.from({ length: many + 1 }, (_, k) => { const [x, y, z] = frame(k, inset)[0]; return [x, y + up, z] })
  for (const [low, high] of [[rail(-0.02, 0.022), rail(0.07, 0.022)], [rail(-0.02, -0.05), rail(-0.02, 0.022)], [rail(0.07, 0.022), rail(0.07, -0.02)]]) pile.sheet([low, high]).sheet([high.map(flip), low.map(flip)])
  return Object.assign(frame, { many, long })
}
const TIED = 0.55
/** a sheet pulled tight from rail to rail over a low ridge, which rests on what stands beneath it, and laced down along both hems */
function cover(pile, frame, from, to, ridge, fine) {
  const { many, long } = frame, reach = (to - from) * long, ties = Math.round(reach / TIED), steps = fine ? ties * 6 : 18, across = fine ? 26 : 10, LIP = 0.80
  const high = s => {
    let i = 1
    while (ridge[i][0] < s && i < ridge.length - 1) i++
    const [[s0, h0], [s1, h1]] = [ridge[i - 1], ridge[i]], t = (s - s0) / (s1 - s0)
    return lerp(h0, h1, t) - 0.16 * (s1 - s0) * t * (1 - t)
  }
  const at = (q, v) => {
    const s = q / steps, [x, y, z] = frame((from + (to - from) * s) * many, -0.035)[0], w = Math.abs(v), over = min(w / LIP, 1), falls = max(w - LIP, 0) / (1 - LIP), h = (high(max(s - 0.012, 0)) + high(s) + high(min(s + 0.012, 1))) / 3
    const tent = 1 - (Math.sqrt(over * over + 0.010) - 0.1) / 0.905, box = 1 - over ** 5, full = smooth(min(max((h - 0.16) / 0.2, 0), 1)) * 0.45, slack = Math.abs(sin(PI * s * ties)), hem = min(0.05 + z * 0.30, 0.155) - 0.034 * slack ** 1.5
    return [x, y + 0.026 + h * lerp(tent, box, full) - 0.05 * h * sin(PI * over) - hem * falls, Math.sign(v) * ((z + 0.006) * over + (0.006 + 0.012 * slack) * falls)]
  }
  const place = i => { const v = i / across * 2 - 1; return Math.sign(v) * (Math.abs(v) < 0.75 ? Math.abs(v) * LIP / 0.75 : LIP + (Math.abs(v) - 0.75) / 0.25 * (1 - LIP)) }
  const rows = Array.from({ length: across + 1 }, (_, i) => Array.from({ length: steps + 1 }, (_, q) => at(q, place(across - i)))), middle = steps >> 1
  let girth = 0
  for (let i = 1; i <= across; i++) girth += hypot(...[0, 1, 2].map(k => rows[i][middle][k] - rows[i - 1][middle][k]))
  pile.of(CLOTH, [1, 1, 1], girth / 4)
  pile.mark = COVER
  const first = pile.uv.length
  pile.sheet(rows)
  for (let i = first; i < pile.uv.length; i += 2) pile.uv[i] = (i - first) / 2 % (steps + 1) / steps * ties * TIED
  pile.mark = AFLOAT
  if (!fine) return
  pile.of(CLOTH, [0.42, 0.38, 0.30])
  for (const v of [-1, 1]) {
    for (let q = 0; q < steps; q += 2) pile.bar(at(q, v), at(q + 2, v), 0.0055, 6)
    for (let n = 1; n < ties; n++) { const [x, y, z] = at(n * 6, v), [, , inner] = at(n * 6, v * LIP); pile.bar([x, y + 0.02, z + 0.004 * v], [x + 0.03, y - 0.10, inner * 0.93], 0.004, 5) }
  }
}

function skiff(fine) {
  const pile = Object.assign(new Pile(), { mark: AFLOAT }), frame = hull(pile, { long: 5.4, beam: t => 0.76 * (t < 0.5 ? 0.80 + 0.20 * smooth(2 * t) : Math.sqrt(max(1 - ((t - 0.5) / 0.5) ** 2.6, 0))), sheer: t => 0.40 + 0.26 * max(t - 0.45, 0) ** 1.4 * 2.6 + 0.05 * (1 - t), keel: t => -0.13 + 0.30 * max(t - 0.75, 0) }, [0.055, 0.20, 0.19], [0.30, 0.25, 0.18], [0.36, 0.20, 0.09], fine)
  pile.of(WOOD, [0.36, 0.22, 0.11], 0.2)
  for (const x of [-1.6, -0.2, 1.1]) pile.box(x - 0.13, 0.27, -0.70, x + 0.13, 0.31, 0.70)
  pile.box(-2.70, -0.1, -0.60, -2.64, 0.44, 0.60).box(-2.3, 0.0, -0.45, 2.0, 0.02, 0.45)
  pile.of(WOOD, [0.44, 0.30, 0.16], 0.5).bar([-2.2, 0.36, -0.30], [1.3, 0.36, -0.42], 0.024, 12).box(1.3, 0.355, -0.51, 1.95, 0.37, -0.34)
  return pile
}
/** the rounded cover of an outboard motor, from its skirt over the top */
function cowl() {
  const rows = [[0.42, 0.80], [0.46, 0.94], [0.60, 1], [0.80, 0.98], [0.93, 0.88], [1.01, 0.68], [1.05, 0.36], [1.06, 0.01]]
  return rows.map(([y, r]) => Array.from({ length: 25 }, (_, i) => { const a = 2 * PI * i / 24, c = cos(a), s_ = sin(a), square = (c ** 4 + s_ ** 4) ** -0.25; return [-3.40 + 0.23 * r * square * c, y, -0.17 * r * square * s_] }))
}
function launch(fine) {
  const pile = Object.assign(new Pile(), { mark: AFLOAT }), frame = hull(pile, { long: 6.4, beam: t => 0.93 * (t < 0.45 ? 0.92 + 0.08 * smooth(t / 0.45) : Math.sqrt(max(1 - ((t - 0.45) / 0.55) ** 2.4, 0))), sheer: t => 0.52 + 0.34 * max(t - 0.4, 0) ** 1.3, keel: t => -0.20 + 0.45 * max(t - 0.72, 0) }, [0.60, 0.59, 0.55], [0.42, 0.40, 0.36], [0.24, 0.12, 0.05], fine)
  cover(pile, frame, 0.27, 0.995, [[0, 0.02], [0.07, 0.10], [0.30, 0.36], [0.52, 0.34], [0.80, 0.14], [1, 0.02]], fine)
  pile.of(WOOD, [0.5, 0.49, 0.45], 0.4).box(-3.20, -0.1, -0.80, -3.12, 0.50, 0.80)
  pile.of(METAL, [0.035, 0.035, 0.040]).sheet(cowl()).box(-3.47, -0.45, -0.05, -3.30, 0.42, 0.05).bar([-3.2, 0.86, 0], [-2.55, 0.94, 0.06], 0.024, 12)
  return pile
}
/** a gondola laid up at her poles beneath a blue cover, steel comb at her bow */
function gondola(fine) {
  const pile = Object.assign(new Pile(), { mark: AFLOAT }), BLACK = [0.012, 0.012, 0.013], long = 10.9, up = t => 0.40 + 0.62 * max(Math.abs(t - 0.48) - 0.20, 0) ** 1.9 * 6.6, frame = hull(pile, { long, beam: t => 0.70 * Math.sqrt(max(1 - (Math.abs(t - 0.5) / 0.5) ** 2.1, 0)), sheer: up, keel: t => -0.16 + 3.6 * max(Math.abs(t - 0.5) - 0.24, 0) ** 1.9, flare: 0.66 }, BLACK, BLACK, BLACK, fine)
  cover(pile, frame, 0.10, 0.915, [[0, 0.02], [0.10, 0.07], [0.33, 0.44], [0.43, 0.38], [0.62, 0.26], [0.86, 0.09], [1, 0.02]], fine)
  const deck = Math.round(frame.many * 0.24)
  for (const [from, to] of [[0, deck], [frame.many - deck, frame.many]]) for (let k = from; k < to; k++) { const [a] = frame(k, 0.03), [b] = frame(k + 1, 0.03), c = [b[0], b[1] + 0.05, 0], d = [a[0], a[1] + 0.05, 0]; pile.of(WOOD, BLACK, 0.1).face([a, b, c, d]).face([[b[0], b[1], -b[2]], [a[0], a[1], -a[2]], d, c]) }
  pile.of(METAL, [0.62, 0.63, 0.64])
  const iron = (points, thick) => { for (let i = 0; i < points.length - 1; i++) { const [[x0, y0, w0], [x1, y1, w1]] = [points[i], points[i + 1]], steep = hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / steep, ny = (x1 - x0) / steep; for (const s of [1, -1]) { const f = [[x0 - nx * w0, y0 - ny * w0, s * thick], [x1 - nx * w1, y1 - ny * w1, s * thick], [x1 + nx * w1, y1 + ny * w1, s * thick], [x0 + nx * w0, y0 + ny * w0, s * thick]]; pile.face(s > 0 ? f : f.reverse()) } } }
  iron([[4.7, 0.42, 0.03], [5.15, 0.62, 0.05], [5.42, 0.86, 0.09], [5.50, 1.12, 0.11], [5.50, 1.32, 0.12], [5.36, 1.46, 0.10], [5.20, 1.47, 0.02]], 0.012)
  for (let k = 0; k < 6; k++) { const y = 0.74 + k * 0.095; pile.box(5.48, y, -0.012, 5.74, y + 0.055, 0.012) }
  pile.box(5.16, 0.92, -0.012, 5.44, 0.98, 0.012)
  iron([[-4.9, 0.55, 0.02], [-5.35, 0.95, 0.02], [-5.45, 1.18, 0.015]], 0.012)
  pile.of(WOOD, [0.20, 0.10, 0.045], 0.8).bar([-2.6, 0.4, 0.62], [-2.55, 0.95, 0.66], 0.045, 12)
  return pile
}

const CLOTHS = [[0.018, 0.090, 0.400], [0.018, 0.090, 0.400], [0.030, 0.120, 0.360], [0.015, 0.255, 0.420], [0.050, 0.075, 0.175], [0.022, 0.060, 0.250]]
/** poles stand in the bed and move with the land; boats float */
export function layMoorings() {
  const red = [0.42, 0.030, 0.026], blue = [0.028, 0.070, 0.22], one = new THREE.Matrix4(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), lean = new THREE.Quaternion(), axis = new THREE.Vector3()
  const posts = plan.posts.map(({ x, z, kind, high }, i) => ({ shape: kind, x, z, matrix: one.compose(at.set(x, 0, z), lean.setFromAxisAngle(axis.set(cos(i * 2.4), 0, sin(i * 2.4)), 0.012 + 0.03 * ((i * 0.618) % 1)).multiply(turn.setFromAxisAngle(UP, i * 1.7)), size.set(1, kind ? high / 3.7 : high, 1)).clone() }))
  const boats = plan.boats.map(({ x, z, turn: a, kind, seed }) => ({ shape: kind, x, z, a, seed: seed / 65536, cloth: CLOTHS[seed * 7 % CLOTHS.length] }))
  return { posts, boats, postShapes: [post(), striped(red, SPIRAL_WHITE), striped(blue, SPIRAL_WHITE), striped(blue, SPIRAL_GOLD)], boatShapes: [skiff, launch, gondola].map(build => [build(true), build(false)]) }
}
