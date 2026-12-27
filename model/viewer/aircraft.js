import { loft, steps } from './loft.js'
import { AIRFRAME, CANOPY, CANVAS, METAL, PAINT, RUBBER, Steel, at } from './steel.js'

const GREY = 0x9ba1a3, BELLY = 0xa9aeb0, SHADE = 0x7f8689, NAVY = 0x20262a, BLACK = 0x121415, STEEL = 0x8f9392, WHITE = 0xc9ccc8, CREAM = 0xc4c6bf, SCORCHED = 0x4a4540, RED = 0xa3190f, GLASS = 0x0c1012, TYRE = 0x191a1a, SEAM = 0x33383a, COVER = 0xa8231a, MISSILE = 0xb9bdbb
const X = at(1, 0, 0), Y = at(0, 1, 0), Z = at(0, 0, 1), HERE = at(0, 0, 0)
const bent = (v, power) => Math.sign(v) * Math.abs(v) ** power

const oval = (x, y, z, wide, up, down, square = 1, sides = 28) => steps(0, 2 * Math.PI, sides).map(a => {
  const c = bent(Math.cos(a), square), s = bent(Math.sin(a), square)
  return at(x, y + (s > 0 ? up : down) * s, z + wide * c)
})
const body = (s, sections, hex, { square, sides, kind = AIRFRAME, about } = {}) => {
  const rows = sections.map(([x, y, z, wide, up, down = up, sq = square]) => oval(x, y, z, wide, up, down, sq, sides)), mid = sections[sections.length >> 1]
  loft(s, HERE, rows, hex, { kind, about: about ?? at(mid[0], mid[1], mid[2]) })
}
const cap = (s, [x, y, z, wide, up, down = up], hex, kind = PAINT) => loft(s, HERE, [0.98, 0.03].map(f => oval(x, y, z, wide * f, up * f, down * f)), hex, { kind, about: at(x - 9, y, z) })

const FOIL = [[1, 0], [0.86, 0.42], [0.6, 0.86], [0.35, 1], [0.14, 0.74], [0.035, 0.38], [0, 0]]
function blade(s, root, tip, hex, { kind = AIRFRAME, thick = 0.05, rows = 2, cuts = [] } = {}) {
  const spanwise = tip.lead.clone().sub(root.lead), chordwise = root.trail.clone().sub(root.lead).normalize(), up = chordwise.clone().cross(spanwise).normalize()
  const section = f => {
    const lead = root.lead.clone().lerp(tip.lead, f), trail = root.trail.clone().lerp(tip.trail, f), high = lead.distanceTo(trail) * thick / 2 * (1 - 0.25 * f)
    return [...FOIL.map(([u, v]) => lead.clone().lerp(trail, u).addScaledVector(up, v * high)), ...FOIL.slice(0, -1).reverse().map(([u, v]) => lead.clone().lerp(trail, u).addScaledVector(up, -v * high))]
  }
  const sections = steps(0, 1, rows).map(section), middle = sections[0].reduce((sum, p) => sum.add(p), at(0, 0, 0)).multiplyScalar(1 / sections[0].length)
  const outward = spanwise.clone().normalize()
  loft(s, HERE, sections, hex, { kind, about: middle.lerp(sections.at(-1)[0], 0.4), lay: p => [p.dot(chordwise), p.dot(outward)] })
  const skin = (f, u, e) => {
    const lead = root.lead.clone().lerp(tip.lead, f), trail = root.trail.clone().lerp(tip.trail, f), high = lead.distanceTo(trail) * thick / 2 * (1 - 0.25 * f), k = Math.max(1, FOIL.findIndex(([v]) => v <= u)), [a, p] = FOIL[k - 1], [b, q] = FOIL[k]
    return lead.lerp(trail, u).addScaledVector(up, e * high * (p + (q - p) * (a - u) / (a - b)))
  }
  s.use(PAINT, 0.1)
  for (const [f, u, g, v] of cuts) for (const e of [-1, 1]) s.tube(steps(0, 1, 6).map(t => skin(f + (g - f) * t, u + (v - u) * t, e)), 0.011, SEAM, { sides: 4 })
  const end = sections.at(-1), n = FOIL.length
  for (let i = 0; i < n - 1; i++) s.face(end[i], end[i + 1], end[2 * n - 2 - i - 1], end[2 * n - 2 - i], hex, kind)
}
const wing = (s, side, [a, b, c, d], hex, options) => {
  const p = ([x, y, z]) => at(x, y, side * z)
  blade(s, { lead: p(a), trail: p(b) }, { lead: p(c), trail: p(d) }, hex, options)
}

function wheel(s, x, z, radius, wide) {
  const y = radius, hub = d => at(x, y, z + d)
  s.use(RUBBER, 0.3)
  s.hoop(hub(0), Z, radius - wide * 0.42, wide * 0.44, TYRE, { segments: 20, sides: 10 })
  s.pipe(hub(-wide * 0.42), hub(wide * 0.42), radius - wide * 0.6, TYRE, { sides: 20 })
  s.use(PAINT, 0.25)
  for (const e of [-1, 1]) {
    s.pipe(hub(e * wide * 0.2), hub(e * wide * 0.44), radius * 0.62, WHITE, { sides: 18, end: radius * 0.55, capped: true })
    s.bolts(hub(e * wide * 0.44), at(0, 0, e), radius * 0.38, 0.018, 8, STEEL)
  }
}
const strut = (s, from, to, radius, hex = WHITE) => s.use(PAINT, 0.2).pipe(from, to, radius, hex, { sides: 10 })
const chains = (s, points, spread = 2.1) => {
  s.use(METAL, 0.4)
  for (const [x, y, z, dx, dz] of points) s.slack(at(x, y, z), at(x + dx * spread, 0.03, z + dz * spread), 0.05, 0.018, 0x5b5d5a, { segments: 5, sides: 4 })
}

const hoopLine = (s, x, y, up, wide) => s.use(PAINT, 0.1).tube(steps(0, 2 * Math.PI, 26).map(a => at(x, y + up * Math.sin(a), wide * Math.cos(a))), 0.01, SEAM, { sides: 4 })
function missile(s, nose, long, radius, fins) {
  const away = d => nose.clone().add(at(-d, 0, 0))
  s.use(PAINT, 0.15).pipe(away(0), away(0.32), radius * 0.15, GLASS, { sides: 12, end: radius })
  s.pipe(away(0.32), away(long), radius, MISSILE, { sides: 12, capped: true })
  s.hoop(away(0.9), X, radius + 0.002, 0.008, 0x8c7a2c, { segments: 12, sides: 4 })
  for (const [d, chord, reach] of fins) for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, out = r => away(d).add(at(0, r * Math.sin(a), r * Math.cos(a)))
    s.face(out(radius), out(reach).add(at(-chord * 0.55, 0, 0)), out(reach).add(at(-chord, 0, 0)), out(radius).add(at(-chord, 0, 0)), 0x9da2a1)
  }
}

function cockpit(s, clear, rows, x) {
  const half = ([px, y, z, wide, up]) => steps(0, Math.PI, 24).map(a => at(px, y + up * Math.sin(a), z + wide * Math.cos(a)))
  loft(clear, HERE, rows.map(half), 0xffffff, { about: at(rows[3][0], rows[3][1] - 1, 0) })
  loft(s, HERE, rows.slice(1, -1).map(([px, y, , wide]) => steps(0, Math.PI, 10).map(a => at(px, y + 0.10 * Math.sin(a), (wide - 0.02) * Math.cos(a)))), 0x16191a, { kind: PAINT, about: at(x, 1, 0) })
  s.use(PAINT, 0.2).beam(at(x + 0.95, rows[2][1] + 0.18, 0), at(x + 0.55, rows[2][1] + 0.30, 0), 0.62, 0.22, BLACK, { capped: true })
  s.beam(at(x + 0.72, rows[2][1] + 0.38, 0), at(x + 0.80, rows[2][1] + 0.58, 0), 0.17, 0.02, 0x3e4a3c, { capped: true, kind: CANOPY })
  s.use(PAINT, 0.3).beam(at(x - 0.35, rows[3][1] - 0.1, 0), at(x - 0.52, rows[3][1] + 0.50, 0), 0.44, 0.14, 0x23282a, { capped: true })
  s.beam(at(x - 0.46, rows[3][1] + 0.44, 0), at(x - 0.50, rows[3][1] + 0.62, 0), 0.30, 0.18, 0x4b5042, { capped: true })
  s.beam(at(x - 0.42, rows[3][1] + 0.08, 0), at(x - 0.45, rows[3][1] + 0.36, 0), 0.32, 0.22, 0x4f5a41, { capped: true })
  for (const e of [-1, 1]) s.beam(at(x - 0.37, rows[3][1] + 0.05, e * 0.11), at(x - 0.40, rows[3][1] + 0.42, e * 0.11), 0.045, 0.25, 0x857a55)
  s.box(x - 1.3, rows[3][1] + 0.12, 0, 0.9, 0.18, 0.42, 0x1c2021)
}

const FOLD = 4.55
export function superHornet({ folded = true } = {}) {
  const s = new Steel(3), clear = new Steel(4)
  body(s, [[9.3, 2.02, 0, 0.02, 0.02], [9.15, 2.03, 0, 0.09, 0.09], [8.7, 2.06, 0, 0.21, 0.21], [7.9, 2.12, 0, 0.36, 0.38, 0.36], [7.05, 2.18, 0, 0.49, 0.54, 0.48]], SHADE, { sides: 32 })
  body(s, [[7.05, 2.18, 0, 0.49, 0.54, 0.48], [6.2, 2.24, 0, 0.60, 0.70, 0.56], [5.2, 2.3, 0, 0.68, 0.82, 0.62], [4.1, 2.35, 0, 0.74, 0.92, 0.68], [2.9, 2.38, 0, 0.80, 0.98, 0.72, 0.9], [1.6, 2.38, 0, 0.88, 0.98, 0.74, 0.8], [0, 2.36, 0, 0.98, 0.92, 0.76, 0.72], [-2, 2.34, 0, 1.05, 0.82, 0.76, 0.68], [-4, 2.32, 0, 1.05, 0.68, 0.72, 0.66], [-6, 2.3, 0, 0.92, 0.48, 0.6, 0.66], [-7.4, 2.28, 0, 0.55, 0.22, 0.34, 0.7]], GREY, { sides: 40 })
  body(s, [[1.85, 3.2, 0, 0.29, 0.33, 0.2], [0.9, 3.17, 0, 0.36, 0.33, 0.2], [-1.6, 3.02, 0, 0.44, 0.26, 0.2], [-4, 2.82, 0, 0.46, 0.18, 0.2], [-6, 2.62, 0, 0.36, 0.1, 0.2]], GREY)
  const canopy = [[6.1, 2.84, 0, 0.12, 0.05], [5.7, 2.90, 0, 0.31, 0.25], [5.2, 2.98, 0, 0.41, 0.50], [4.5, 3.05, 0, 0.455, 0.71], [3.8, 3.10, 0, 0.45, 0.77], [3.0, 3.15, 0, 0.41, 0.68], [2.3, 3.19, 0, 0.35, 0.50], [1.7, 3.22, 0, 0.29, 0.34]]
  cockpit(s, clear, canopy, 4.35)
  hoopLine(s, 7.05, 2.21, 0.53, 0.5)
  s.use(AIRFRAME, 0.2)
  const bow = ([x, y, , wide, up], lean) => s.tube(steps(0, Math.PI, 14).map(a => at(x + lean * Math.sin(a), y + (up + 0.012) * Math.sin(a), (wide + 0.012) * Math.cos(a))), 0.035, GREY, { sides: 6 })
  bow([4.95, 3.02, 0, 0.43, 0.60], -0.10)
  bow([1.75, 3.23, 0, 0.30, 0.36], 0)
  for (const side of [-1, 1]) {
    const out = z => side * z
    s.tube(canopy.slice(0, -1).map(([x, y, , wide]) => at(x, y, out(wide + 0.01))), 0.03, GREY, { sides: 6 })
    body(s, [[2.4, 1.92, out(1.12), 0.44, 0.56, 0.56], [1.2, 1.94, out(1.14), 0.50, 0.60, 0.58], [-1, 1.98, out(1.12), 0.56, 0.62, 0.58], [-3.2, 2.06, out(0.98), 0.62, 0.64, 0.6], [-5.2, 2.16, out(0.78), 0.64, 0.64, 0.62], [-6.9, 2.24, out(0.68), 0.58, 0.58, 0.58]].map((row, i) => [...row, [0.32, 0.36, 0.5, 0.7, 0.9, 1][i]]), BELLY, { sides: 28 })
    cap(s, [2.41, 1.92, out(1.12), 0.40, 0.50, 0.50], folded ? COVER : BLACK)
    missile(s, at(0.9, 1.44, out(1.55)), 3.6, 0.09, [[1.7, 0.34, 0.27], [3.2, 0.32, 0.27]])
    body(s, [[-6.9, 2.24, out(0.68), 0.55, 0.55], [-7.6, 2.26, out(0.68), 0.52, 0.52], [-8.5, 2.28, out(0.68), 0.41, 0.41]], SCORCHED, { kind: METAL, sides: 24 })
    body(s, [[-8.5, 2.28, out(0.68), 0.41, 0.41], [-8.35, 2.28, out(0.68), 0.36, 0.36], [-7.3, 2.26, out(0.68), 0.34, 0.34]], BLACK, { sides: 24, kind: RUBBER, about: at(-8, 2.28, out(0.68)) })
    loft(s, HERE, [0.34, 0.02].map(r => oval(-7.4, 2.26, out(0.68), r, r, r, 1, 24)), BLACK, { kind: RUBBER, about: at(0, 2, 0) })
    if (folded) loft(s, HERE, [0.40, 0.02].map(r => oval(-8.47, 2.28, out(0.68), r, r, r, 1, 24)), COVER, { kind: CANVAS, about: at(0, 2, 0) })
    s.use(METAL, 0.3)
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; s.pipe(at(-7.0, 2.24 + 0.56 * Math.sin(a), out(0.68) + 0.56 * Math.cos(a)), at(-8.5, 2.28 + 0.415 * Math.sin(a), out(0.68) + 0.415 * Math.cos(a)), 0.016, 0x2c2927, { sides: 4 }) }
    wing(s, side, [[5.9, 2.66, 0.52], [-1.5, 2.74, 0.7], [1.45, 2.74, 1.72], [-1.5, 2.74, 1.76]], GREY, { thick: 0.028, rows: 3 })
    wing(s, side, [[1.1, 2.74, 1.55], [-3.6, 2.72, 1.5], [-0.7, 2.66, FOLD], [-3.45, 2.64, FOLD]], GREY, { thick: 0.05, rows: 3, cuts: [[0.06, 0.72, 0.96, 0.66], [0.06, 0.72, 0.06, 0.99], [0.06, 0.13, 0.96, 0.17]] })
    const lead = [-0.72, 2.68, FOLD + 0.03], trail = [-3.44, 2.66, FOLD + 0.03]
    const [tipLead, tipTrail] = folded ? [[-1.72, 4.98, FOLD - 0.48], [-3.4, 4.98, FOLD - 0.48]] : [[-1.95, 2.6, 6.72], [-3.35, 2.6, 6.72]]
    wing(s, side, [lead, trail, tipLead, tipTrail], GREY, { thick: 0.045, rows: 2, cuts: [[0.06, 0.70, 0.94, 0.72], [0.94, 0.72, 0.94, 0.99], [0.04, 0.17, 0.96, 0.20]] })
    s.use(METAL, 0.2)
    if (folded) for (const x of [-0.95, -1.7, -2.5, -3.2]) s.box(x, 2.7, out(FOLD), 0.16, 0.16, 0.18, STEEL)
    const rail = folded ? y => at(-1.2 - y, 5.02, out(FOLD - 0.52)) : y => at(-1.2 - y, 2.6, out(6.8))
    s.use(AIRFRAME, 0.2).pipe(rail(0), rail(2.6), 0.055, GREY, { sides: 8, capped: true })
    missile(s, rail(-0.55).add(at(0, folded ? 0.02 : -0.02, out(folded ? -0.13 : 0.15))), 2.95, 0.064, [[0.38, 0.2, 0.2], [2.5, 0.42, 0.31]])
    const base = [at(-2.55, 2.86, out(1.12)), at(-5.95, 2.72, out(1.14))], top = [at(-4.75, 5.08, out(2.06)), at(-6.45, 5.02, out(2.04))]
    blade(s, { lead: base[0], trail: base[1] }, { lead: top[0], trail: top[1] }, GREY, { thick: 0.045, rows: 3, cuts: [[0.12, 0.68, 0.70, 0.66], [0.12, 0.68, 0.12, 0.99], [0.70, 0.66, 0.70, 0.99]] })
    s.pipe(top[0].clone().lerp(top[1], 0.3).add(at(0, -0.28, 0)), top[1].clone().add(at(-0.25, -0.3, 0)), 0.045, GREY, { sides: 6, capped: true })
    wing(s, side, [[-5.6, 2.12, 1.1], [-8.1, 2.12, 1.15], [-7.35, 2.08, 3.45], [-8.75, 2.08, 3.45]], GREY, { thick: 0.045 })
    body(s, [[2.6, 1.42, out(2.75), 0.02, 0.02], [2.2, 1.42, out(2.75), 0.19, 0.19], [1.5, 1.42, out(2.75), 0.31, 0.31], [0.3, 1.42, out(2.75), 0.345, 0.345], [-1.1, 1.42, out(2.75), 0.3, 0.3], [-2.1, 1.42, out(2.75), 0.12, 0.12], [-2.35, 1.42, out(2.75), 0.02, 0.02]], BELLY, { sides: 22 })
    s.use(AIRFRAME, 0.3)
    s.beam(at(0.9, 2.16, out(2.75)), at(-1.7, 2.16, out(2.75)), 0.13, 0.98, GREY, { capped: true })
    s.beam(at(0.1, 2.34, out(3.75)), at(-2.2, 2.34, out(3.75)), 0.11, 0.56, GREY, { capped: true })
    s.pipe(at(0.8, 1.98, out(3.75)), at(-2.2, 1.98, out(3.75)), 0.09, WHITE, { sides: 10, capped: true })
    s.pipe(at(1.2, 1.98, out(3.75)), at(0.8, 1.98, out(3.75)), 0.015, WHITE, { sides: 10, end: 0.09 })
    for (const [x, high] of [[0.1, 0.24], [-2, 0.2]]) { s.box(x, 1.98, out(3.75), 0.3, 2 * high, 0.015, WHITE); s.box(x, 1.98, out(3.75), 0.3, 0.015, 2 * high, WHITE) }
    strut(s, at(-0.3, 1.75, out(1.15)), at(-0.95, 0.62, out(1.5)), 0.085)
    strut(s, at(-0.95, 0.62, out(1.5)), at(-0.7, 0.4, out(1.42)), 0.07)
    strut(s, at(-1.6, 1.7, out(1.15)), at(-0.95, 0.7, out(1.48)), 0.045, STEEL)
    s.pipe(at(-0.7, 0.4, out(1.35)), at(-0.7, 0.4, out(1.68)), 0.05, STEEL, { sides: 8 })
    wheel(s, -0.7, out(1.66), 0.4, 0.27)
    s.use(AIRFRAME, 0.3).beam(at(0.4, 1.28, out(1.62)), at(-1.9, 1.28, out(1.62)), 0.025, 0.62, WHITE, { capped: true })
    s.use(PAINT, 0.2).box(5.6, 2.02, out(0.62), 0.34, 0.03, 0.03, 0x7a7f63)
  }
  body(s, [[1.9, 1.22, 0, 0.02, 0.02], [1.4, 1.22, 0, 0.22, 0.22], [0.5, 1.22, 0, 0.33, 0.33], [-0.8, 1.22, 0, 0.345, 0.345], [-2, 1.22, 0, 0.28, 0.28], [-3, 1.22, 0, 0.05, 0.05]], BELLY, { sides: 22 })
  s.use(AIRFRAME, 0.3).beam(at(0.8, 1.6, 0), at(-1.6, 1.6, 0), 0.13, 0.3, GREY, { capped: true })
  strut(s, at(4.75, 1.8, 0), at(4.62, 0.34, 0), 0.085)
  strut(s, at(3.7, 1.75, 0), at(4.6, 0.8, 0), 0.05, STEEL)
  strut(s, at(4.62, 0.52, 0), at(5.5, 0.36, 0), 0.035, STEEL)
  s.pipe(at(4.62, 0.33, -0.2), at(4.62, 0.33, 0.2), 0.05, STEEL, { sides: 8 })
  for (const e of [-1, 1]) wheel(s, 4.62, e * 0.17, 0.28, 0.15)
  s.use(AIRFRAME, 0.3).box(5.15, 1.32, 0.42, 1.2, 0.62, 0.025, WHITE)
  s.box(5.05, 1.32, -0.42, 0.9, 0.62, 0.025, WHITE)
  s.use(METAL, 0.3).pipe(at(-3.9, 1.6, 0), at(-7.6, 1.34, 0), 0.05, 0x3a3a38, { sides: 8 })
  s.box(-7.7, 1.3, 0, 0.34, 0.12, 0.16, 0x3a3a38)
  chains(s, [[4.6, 0.7, 0.1, 0.5, 0.8], [4.6, 0.7, -0.1, 0.5, -0.8], [-0.9, 0.7, 1.5, 0.7, 0.7], [-0.9, 0.7, 1.5, -0.8, 0.6], [-0.9, 0.7, -1.5, 0.7, -0.7], [-0.9, 0.7, -1.5, -0.8, -0.6]])
  s.use(PAINT, 0.2)
  for (const e of [-1, 1]) s.pipe(at(7.6, 2.06, e * 0.42), at(7.85, 2.03, e * 0.54), 0.015, STEEL, { sides: 5 })
  s.beam(at(-1.2, 3.22, 0), at(-1.6, 3.44, 0), 0.025, 0.3, GREY, { capped: true })
  return { body: s.geometry(), clear: clear.geometry() }
}

export function markHornet(signs, put, { modex, folded = true }) {
  for (const side of [-1, 1]) {
    const along = at(side, 0, 0), sign = (id, x, y, z, tall, lean = 0) => put(id, at(x, y, side * z), along, at(0, Math.cos(lean), -side * Math.sin(lean)), tall)
    sign(`modex${modex}`, 6.55, 2.36, 0.615, 0.4, 0.1)
    sign('insignia', 4.3, 2.3, 0.765, 0.5, 0)
    sign('squadron', -1.4, 2.78, 1.02, 0.2, 0.5)
    const fin = at(0, 2.2, side * 0.92).normalize(), faces = at(side, 0, 0)
    put('tail', at(-4.95, 3.95, side * 1.675), faces, fin, 0.62)
    put(`modex${modex}`, at(-5.6, 4.7, side * 1.975), faces, fin, 0.2)
  }
  if (!folded) put('insignia', at(-2.2, 2.78, -4.6), at(0, 0, 1), X, 0.9)
}

export function hawkeye() {
  const s = new Steel(17)
  body(s, [[8.75, 2.25, 0, 0.05, 0.05], [8.6, 2.25, 0, 0.42, 0.4, 0.4], [8.1, 2.3, 0, 0.82, 0.74, 0.78], [7.3, 2.4, 0, 1.02, 0.98, 0.98], [6.2, 2.5, 0, 1.08, 1.28, 1.08], [4.6, 2.55, 0, 1.08, 1.32, 1.1], [2, 2.55, 0, 1.08, 1.3, 1.1], [-1.5, 2.6, 0, 1.06, 1.22, 1.08], [-4, 2.75, 0, 0.92, 1.0, 0.95], [-6, 2.95, 0, 0.68, 0.72, 0.68], [-7.8, 3.12, 0, 0.36, 0.4, 0.34], [-8.7, 3.18, 0, 0.12, 0.14, 0.12]], CREAM, { sides: 36 })
  body(s, [[8.78, 2.2, 0, 0.03, 0.03], [8.66, 2.2, 0, 0.42, 0.26], [8.34, 2.22, 0, 0.66, 0.36]], NAVY)
  for (const side of [-1, 1]) {
    const out = z => side * z
    const pane = (a, b, c, d) => s.use(CANOPY).face(...(side > 0 ? [a, b, c, d] : [d, c, b, a]).map(([x, y, z]) => at(x, y, out(z))), GLASS)
    pane([7.72, 3.16, 0.06], [7.6, 3.14, 0.62], [6.95, 3.68, 0.54], [6.98, 3.74, 0.06])
    pane([7.52, 3.1, 0.7], [6.75, 3.02, 1.05], [6.62, 3.5, 0.86], [6.9, 3.62, 0.62])
    pane([6.6, 3.0, 1.07], [5.95, 2.98, 1.1], [5.95, 3.48, 0.9], [6.5, 3.5, 0.86])
    s.use(PAINT, 0.2)
    for (const x of [1.4, -0.9]) s.pipe(at(x, 3.0, out(1.0)), at(x, 3.0, out(1.075)), 0.2, NAVY, { sides: 16, capped: true, kind: CANOPY })
    wing(s, side, [[1.75, 3.78, 0], [-1.7, 3.72, 0], [1.6, 3.8, 3.85], [-1.6, 3.74, 3.85]], CREAM, { thick: 0.13, rows: 3 })
    const n = z => out(z)
    body(s, [[4.35, 3.1, n(3.3), 0.36, 0.42, 0.5], [3.4, 3.12, n(3.3), 0.48, 0.55, 0.66], [2, 3.15, n(3.3), 0.52, 0.6, 0.7], [0, 3.2, n(3.3), 0.5, 0.58, 0.62], [-1.8, 3.35, n(3.3), 0.4, 0.42, 0.44], [-3.1, 3.5, n(3.3), 0.24, 0.24, 0.24]], CREAM, { sides: 26 })
    cap(s, [4.38, 2.86, n(3.3), 0.26, 0.2, 0.22], BLACK)
    loft(s, HERE, [0.24, 0.02].map(r => oval(-3.1, 3.5, n(3.3), r, r, r)), BLACK, { kind: RUBBER, about: at(9, 3, n(3.3)) })
    body(s, [[5.15, 3.12, n(3.3), 0.03, 0.03], [5.0, 3.12, n(3.3), 0.16, 0.16], [4.7, 3.12, n(3.3), 0.27, 0.27], [4.36, 3.12, n(3.3), 0.31, 0.31]], NAVY)
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + 0.2, d = at(0, Math.sin(a), Math.cos(a)), t = at(0, Math.cos(a), -Math.sin(a)), hub = at(4.7, 3.12, n(3.3)), rows = [[0.2, 0.08, 0.10], [0.7, 0.13, 0.07], [1.3, 0.17, 0.04], [1.85, 0.16, 0.02], [2.02, 0.09, 0.01]]
      rows.slice(1).forEach(([r, w, l], i) => {
        const [q, v, m] = rows[i], spot = (r, w, l, e) => hub.clone().addScaledVector(d, r).addScaledVector(t, w * e).add(at(l * e, 0, 0)), hex = r > 1.9 ? 0xd8d6cb : BLACK
        s.use(PAINT, 0.1).face(spot(q, v, m, -1), spot(q, v, m, 1), spot(r, w, l, 1), spot(r, w, l, -1), hex)
      })
    }
    strut(s, at(0.6, 2.7, n(3.3)), at(0.35, 0.5, n(3.3)), 0.1)
    strut(s, at(-0.9, 2.8, n(3.3)), at(0.3, 0.9, n(3.3)), 0.055, STEEL)
    wheel(s, 0.35, n(3.55), 0.5, 0.32)
    for (const e of [-1, 1]) s.use(PAINT, 0.2).box(0.4, 1.95, n(3.3) + e * 0.5, 2, 0.9, 0.03, WHITE)
    const fold = z => at(-0.2, 3.85, out(z))
    s.use(METAL, 0.2).pipe(fold(3.8), fold(4.35), 0.16, STEEL, { sides: 12, capped: true })
    blade(s, { lead: at(1.3, 4.75, out(4.28)), trail: at(1.3, 2.35, out(4.52)) }, { lead: at(-6.9, 4.3, out(4.1)), trail: at(-6.9, 2.95, out(4.24)) }, CREAM, { thick: 0.12, rows: 3 })
    s.use(PAINT, 0.2).pipe(at(-6.4, 3.4, out(4.1)), at(-7.4, 3.3, out(2.7)), 0.05, STEEL, { sides: 8 })
    wing(s, side, [[-6.9, 3.35, 0], [-8.6, 3.35, 0], [-7.2, 3.9, 3.8], [-8.6, 3.9, 3.8]], CREAM, { thick: 0.09 })
    for (const [z, y, high] of [[3.85, 3.92, 1.15], [1.55, 3.6, 1.25]]) blade(s, { lead: at(-7.05, y - high * 0.62, out(z)), trail: at(-8.95, y - high * 0.62, out(z)) }, { lead: at(-7.75, y + high, out(z)), trail: at(-9.05, y + high, out(z)) }, z > 3 ? CREAM : NAVY, { thick: 0.08 })
  }
  for (const [x, z] of [[0.75, 0.42], [0.75, -0.42], [-1.35, 0.42], [-1.35, -0.42]]) s.use(PAINT, 0.2).beam(at(x, 3.7, z), at(-0.3 + (x + 0.3) * 0.4, 5.0, z * 0.6), 0.22, 0.12, CREAM)
  s.use(PAINT, 0.2).pipe(at(-0.3, 4.7, 0), at(-0.3, 5.05, 0), 0.5, CREAM, { sides: 18 })
  const dome = [[0.03, 0.42], [1.2, 0.38], [2.4, 0.28], [3.2, 0.14], [3.58, 0.04], [3.66, 0], [3.58, -0.04], [3.2, -0.14], [2.4, -0.28], [1.2, -0.36], [0.5, -0.38]]
  loft(s, HERE, dome.map(([r, h]) => steps(0, 2 * Math.PI, 56).map(a => at(-0.3 + r * Math.cos(a), 5.35 + h, r * Math.sin(a)))), 0xd2d3cc, { kind: AIRFRAME, about: at(-0.3, 5.35, 0), lay: p => [p.x, p.z] })
  s.pipe(at(-0.3, 5.7, 0), at(-0.3, 5.92, 0), 0.2, CREAM, { sides: 12, end: 0.1, capped: true })
  strut(s, at(6.6, 1.6, 0), at(6.75, 0.36, 0), 0.09)
  strut(s, at(5.5, 1.6, 0), at(6.7, 0.8, 0), 0.05, STEEL)
  for (const e of [-1, 1]) wheel(s, 6.75, e * 0.2, 0.33, 0.19)
  chains(s, [[6.7, 0.8, 0.1, 0.4, 0.9], [6.7, 0.8, -0.1, 0.4, -0.9], [0.4, 0.8, 3.3, 0.8, 0.6], [0.4, 0.8, 3.3, -0.8, 0.6], [0.4, 0.8, -3.3, 0.8, -0.6], [0.4, 0.8, -3.3, -0.8, -0.6]])
  return { body: s.geometry() }
}

export function markHawkeye(signs, put, modex) {
  for (const side of [-1, 1]) {
    const along = at(side, 0, 0), sign = (id, x, y, z, tall, lean = 0) => put(id, at(x, y, side * z), along, at(0, Math.cos(lean), -side * Math.sin(lean)), tall)
    sign(`modex${modex}`, 6.6, 2.5, 1.115, 0.5)
    sign('insignia', 4, 2.55, 1.125, 0.8)
    sign('navy', -2.6, 2.7, 1.055, 0.55)
  }
}

export function seahawk() {
  const s = new Steel(29)
  body(s, [[4.7, 1.5, 0, 0.04, 0.05], [4.5, 1.5, 0, 0.5, 0.3, 0.42], [3.9, 1.6, 0, 0.88, 0.62, 0.72], [3.1, 1.72, 0, 1.08, 0.98, 0.9], [2.2, 1.75, 0, 1.16, 1.12, 0.95], [0.5, 1.75, 0, 1.18, 1.12, 0.95], [-2, 1.76, 0, 1.12, 1.08, 0.92], [-3.4, 1.95, 0, 0.82, 0.86, 0.7], [-4.6, 2.2, 0, 0.46, 0.52, 0.42], [-6.6, 2.4, 0, 0.32, 0.38, 0.3], [-8.4, 2.55, 0, 0.24, 0.3, 0.24], [-9, 2.62, 0, 0.1, 0.12, 0.1]].map(row => [...row, 0.72]), SHADE, { sides: 36 })
  body(s, [[2.1, 2.8, 0, 0.5, 0.1, 0.2], [1.3, 2.9, 0, 0.86, 0.5, 0.3], [-0.4, 2.9, 0, 0.9, 0.56, 0.3], [-2.2, 2.85, 0, 0.74, 0.42, 0.3], [-3.7, 2.7, 0, 0.3, 0.1, 0.2]], SHADE)
  for (const side of [-1, 1]) {
    const out = z => side * z, pane = (kind, hex, ...p) => s.use(kind).face(...(side > 0 ? p : p.reverse()).map(([x, y, z]) => at(x, y, out(z))), hex)
    pane(CANOPY, GLASS, [4.02, 2.16, 0.05], [3.86, 2.16, 0.74], [2.98, 2.76, 0.66], [3.02, 2.82, 0.05])
    pane(CANOPY, GLASS, [3.6, 1.95, 1.02], [2.4, 1.95, 1.18], [2.4, 2.62, 0.98], [3.0, 2.62, 0.88])
    pane(CANOPY, GLASS, [0.9, 1.98, 1.2], [-0.7, 1.98, 1.19], [-0.7, 2.5, 1.1], [0.9, 2.5, 1.11])
    body(s, [[1.5, 3.02, out(0.72), 0.27, 0.27], [0, 3.02, out(0.74), 0.33, 0.32], [-1.7, 2.98, out(0.78), 0.3, 0.28], [-2.5, 2.96, out(0.88), 0.22, 0.22]], SHADE, { sides: 18 })
    cap(s, [1.52, 3.02, out(0.72), 0.22, 0.22], BLACK)
    strut(s, at(1.6, 1.2, out(1.0)), at(1.35, 0.4, out(1.45)), 0.08)
    strut(s, at(0.6, 1.1, out(1.0)), at(1.3, 0.55, out(1.4)), 0.045, STEEL)
    wheel(s, 1.35, out(1.52), 0.33, 0.24)
    wing(s, side, [[-8.0, 2.62, 0.1], [-9.1, 2.62, 0.1], [-8.1, 2.62, 1.0], [-9.0, 2.62, 1.0]], SHADE, { thick: 0.09 })
  }
  for (const side of [-1, 1]) {
    const out = z => side * z
    s.use(PAINT, 0.2)
    for (const [a, b] of [[[3.62, 1.92, 1.03], [3.0, 2.66, 0.89]], [[2.4, 1.92, 1.19], [2.4, 2.66, 0.99]], [[3.62, 1.92, 1.03], [2.4, 1.92, 1.19]], [[3.0, 2.66, 0.89], [2.4, 2.66, 0.99]], [[3.88, 2.14, 0.76], [2.98, 2.79, 0.68]]]) s.pipe(at(a[0], a[1], out(a[2])), at(b[0], b[1], out(b[2])), 0.035, SHADE, { sides: 6 })
    for (const y of [0.98, 2.64]) s.box(0.1, y, out(y > 2 ? 1.07 : 1.13), 3.4, 0.05, 0.06, 0x5d6467)
    for (const x of [1.15, -0.95]) s.beam(at(x, 1.02, out(1.17)), at(x, 2.58, out(1.1)), 0.02, 0.02, SEAM)
    for (const x of [0.9, -0.7]) s.beam(at(x, 1.96, out(1.205)), at(x, 2.52, out(1.12)), 0.03, 0.04, SHADE)
    s.beam(at(0.1, 1.2, out(1.0)), at(0.1, 1.24, out(1.95)), 0.6, 0.12, SHADE, { capped: true })
    missile(s, at(0.95, 0.98, out(1.86)), 1.65, 0.09, [[0.5, 0.18, 0.18], [1.3, 0.26, 0.2]])
    s.use(METAL, 0.4).pipe(at(-2.4, 2.98, out(0.9)), at(-2.85, 3.02, out(1.12)), 0.21, SCORCHED, { sides: 16, end: 0.19, capped: true, tip: BLACK })
  }
  s.use(PAINT, 0.2).ball(at(4.75, 1.18, 0), 0.24, 0x35393a, { rows: 10, sides: 16 })
  s.pipe(at(4.86, 1.2, 0.05), at(4.99, 1.2, 0.06), 0.07, GLASS, { sides: 12, capped: true, kind: CANOPY })
  s.pipe(at(4.6, 1.2, 0), at(4.45, 1.45, 0), 0.12, SHADE, { sides: 10 })
  s.use(METAL, 0.3).pipe(at(-0.2, 3.3, 0), at(-0.2, 4.0, 0), 0.13, STEEL, { sides: 12 })
  s.pipe(at(-0.2, 3.86, 0), at(-0.2, 4.08, 0), 0.42, 0x3a3e40, { sides: 18, end: 0.3, capped: true })
  for (const [k, z] of [-0.95, -0.35, 0.35, 0.95].entries()) {
    const hub = at(-0.5, 3.98, z * 0.4), mid = at(-3.5, 4.02 + 0.03 * k, z), tip = at(-8.4, 3.62 + 0.05 * k, z * 1.05)
    s.use(PAINT, 0.1).beam(hub, mid, 0.42, 0.06, 0x33383a, { capped: true })
    s.beam(mid, tip, 0.42, 0.05, 0x33383a, { capped: true })
  }
  s.beam(at(-3.6, 3.0, 0), at(-3.6, 4.06, 0), 0.06, 0.5, STEEL)
  s.beam(at(-3.6, 4.0, -1.1), at(-3.6, 4.0, 1.1), 0.08, 0.08, STEEL)
  blade(s, { lead: at(-7.7, 2.75, 0), trail: at(-9.2, 2.75, 0) }, { lead: at(-9.1, 4.35, 0), trail: at(-9.9, 4.35, 0) }, SHADE, { thick: 0.14 })
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5; s.use(PAINT, 0.1).beam(at(-9.35, 4.1, 0.24), at(-9.35 + 1.6 * Math.cos(a), 4.1 + 1.6 * Math.sin(a), 0.26), 0.03, 0.2, 0x33383a, { capped: true }) }
  s.pipe(at(-9.35, 4.1, 0), at(-9.35, 4.1, 0.32), 0.12, STEEL, { sides: 10, capped: true })
  strut(s, at(-4.6, 1.85, 0), at(-4.9, 0.3, 0), 0.06)
  wheel(s, -4.9, 0, 0.22, 0.16)
  s.pipe(at(3.3, 1.02, 0), at(3.3, 0.62, 0), 0.42, 0x6f7679, { sides: 20, capped: true, kind: AIRFRAME })
  chains(s, [[1.4, 0.6, 1.4, 0.8, 0.6], [1.4, 0.6, 1.4, -0.8, 0.6], [1.4, 0.6, -1.4, 0.8, -0.6], [1.4, 0.6, -1.4, -0.8, -0.6]], 1.7)
  return { body: s.geometry() }
}
