import { BRICK, BROADLEAF, CLOTH, GLASS, LEAF, METAL, PETALS, PLASTER, Pile, STACKED, STONE, TILES, WOOD } from './masonry.js'
import { chance } from './venice-land.js'

const { cos, sin, PI, sqrt } = Math
const WHITE = [1, 1, 1], IRON = [0.030, 0.030, 0.032], RECESS = -0.16, PROUD = 0.055
const lift = (outline, z) => outline.map(([x, y]) => [x, y, z])

/** The shapes openings are cut to, from the foot of the left jamb over the top to the foot of the right one. `more` widens the opening by the stone about it. */
const square = (w, h) => (more = 0, foot = 0) => [[-w / 2 - more, foot], [-w / 2 - more, h + more], [w / 2 + more, h + more], [w / 2 + more, foot]]
const round = (w, h, steps = 24) => (more = 0, foot = 0) => {
  const r = w / 2 + more, y = h - w / 2
  return [[-r, foot], ...Array.from({ length: steps + 1 }, (_, i) => [-r * cos(PI * i / steps), y + r * sin(PI * i / steps)]), [r, foot]]
}
/** the pointed arch of Venetian windows, whose sides turn outwards again just below the tip */
const ogee = (w, h, steps = 18) => (more = 0, foot = 0) => {
  const r = w / 2 + more, rise = w * 0.98 + more * 1.9, y = h - w * 0.98, side = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps, swell = t < 0.62 ? sqrt(1 - (t / 0.80) ** 2) : 0.632 * (1 - t) / 0.38 * (0.72 + 0.28 * (1 - t) / 0.38)
    return [-r * swell, y + rise * t]
  })
  return [[-r, foot], ...side, ...side.slice(0, -1).reverse().map(([x, v]) => [-x, v]), [r, foot]]
}
/** the same arch within, with a cusp on either side */
const trefoil = (w, h, steps = 18) => (more = 0, foot = 0) => {
  const cusp = 0.5, lobe = t => t < cusp ? 0.56 + 0.44 * sqrt(1 - (t / cusp) ** 2.6) : 0.60 * sqrt(Math.max(1 - ((t - cusp) / (1 - cusp)) ** 1.7, 0)), outline = ogee(w, h, steps)(more, foot)
  return outline.map(([x, y], i) => { const k = i <= steps + 1 ? i - 1 : 2 * steps + 1 - i; return i === 0 || i === outline.length - 1 ? [x, y] : [Math.sign(x) * (w / 2) * lobe(k / steps), y] })
}

const tall = 1.72, SHAPES = {
  tall: { w: 0.94, h: tall, cut: square(0.94, tall) },
  low: { w: 0.86, h: 1.02, cut: square(0.86, 1.02) },
  barred: { w: 0.80, h: 0.92, cut: square(0.80, 0.92), rim: 0.13 },
  arched: { w: 0.98, h: 2.12, cut: round(0.98, 2.12) },
  gothic: { w: 0.92, h: 2.62, cut: ogee(0.92, 2.62), within: trefoil(0.92, 2.50) },
  gate: { w: 1.90, h: 3.05, cut: round(1.90, 3.05, 32), rim: 0.26 },
  door: { w: 1.10, h: 2.30, cut: square(1.10, 2.30), rim: 0.17 },
}
export const RIM = 0.125
const HOLES = { arched: round(0.98, 2.12, 8), gothic: ogee(0.92, 2.62, 7), gate: round(1.90, 3.05, 10) }
/** the hole in the wall behind each kind of opening, a little smaller than the stone that hides its edge */
export const openings = Object.fromEntries(Object.entries(SHAPES).map(([name, { w, h, cut, rim = RIM }]) => [name, { w, h, rim, hole: (HOLES[name] ?? cut)(rim - 0.035, name === 'gate' || name === 'door' ? 0 : -0.09) }]))

function surround(pile, { cut, within = cut, rim = RIM }, depth = RECESS) {
  const outer = cut(rim), inner = within(0), proud = lift(outer, PROUD), lip = lift(inner, PROUD - 0.012)
  pile.mark = STACKED
  pile.of(STONE, [0.90, 0.88, 0.83]).strip(lift(outer, 0), proud).strip(proud, lip).strip(lip, lift(inner, depth))
  pile.mark = 0
}
function sill(pile, w, rim = RIM) {
  pile.of(STONE, [0.93, 0.92, 0.88]).box(-w / 2 - rim - 0.07, -0.11, RECESS, w / 2 + rim + 0.07, 0, 0.15, { back: false }).box(-w / 2 - rim, -0.17, 0, w / 2 + rim, -0.11, 0.075, { back: false, bottom: true })
}
function crown(pile, w, h) {
  const top = h + RIM
  pile.of(STONE, [0.93, 0.92, 0.88]).box(-w / 2 - RIM - 0.03, top, 0, w / 2 + RIM + 0.03, top + 0.07, 0.10, { back: false }).box(-w / 2 - RIM - 0.08, top + 0.07, 0, w / 2 + RIM + 0.08, top + 0.12, 0.155, { back: false })
}
/** glass is drawn as one pane whose own coordinates say where on the window it lies */
function pane(pile, w, y0, y1, z) {
  pile.of(GLASS, WHITE).face([[-w / 2, y0, z], [w / 2, y0, z], [w / 2, y1, z], [-w / 2, y1, z]], [[0, 0], [1, 0], [1, 1], [0, 1]])
}
function casement(pile, w, h, rows, z = RECESS + 0.05) {
  const frame = [0.62, 0.58, 0.50], bar = (x0, y0, x1, y1, front) => pile.box(x0, y0, z - 0.04, x1, y1, z + front, { back: false })
  pile.of(METAL, frame)
  for (const s of [-1, 1]) bar(Math.min(s * w / 2, s * (w / 2 - 0.055)), 0, Math.max(s * w / 2, s * (w / 2 - 0.055)), h, 0.02)
  bar(-w / 2, 0, w / 2, 0.07, 0.02)
  bar(-w / 2, h - 0.06, w / 2, h, 0.02)
  bar(-0.045, 0, 0.045, h, 0.032)
  for (let k = 1; k < rows; k++) bar(-w / 2, h * k / rows - 0.014, w / 2, h * k / rows + 0.014, 0.008)
  pane(pile, w, 0, h, z - 0.02)
}
/** a plank shutter hung at x = 0 and reaching along +x, its battens outward */
function leaf(pile, wide, h, place) {
  const own = new Pile()
  own.of(WOOD, WHITE).box(0.004, 0.02, 0, wide - 0.004, h - 0.02, 0.032)
  for (const y of [0.16, 0.5, 0.84]) own.box(0.03, h * y - 0.045, 0.032, wide - 0.03, h * y + 0.045, 0.056, { back: false })
  for (let k = 1; k < 4; k++) own.of(WOOD, [0.28, 0.28, 0.28]).box(wide * k / 4 - 0.004, 0.03, 0.030, wide * k / 4 + 0.004, h - 0.03, 0.0335, { back: false, bottom: false })
  own.of(METAL, IRON)
  for (const y of [0.16, 0.84]) own.box(-0.05, h * y - 0.02, 0.012, wide * 0.55, h * y + 0.02, 0.060, { back: false })
  pour(pile, own, place)
}
/** adds one pile to another, each point moved by `place`, which also turns its normals */
export function pour(pile, own, place) {
  const first = pile.position.length / 3, zero = place([0, 0, 0])
  for (let k = 0; k < own.position.length; k += 3) {
    const p = place(own.position.slice(k, k + 3)), n = place(own.normal.slice(k, k + 3))
    pile.position.push(...p)
    pile.normal.push(n[0] - zero[0], n[1] - zero[1], n[2] - zero[2])
  }
  for (const name of ['uv', 'made', 'tint']) for (const v of own[name]) pile[name].push(v)
  for (const i of own.index) pile.index.push(first + i)
}

/** a pair of shutters hung beside a window: each has swung by some share of a half turn, from shut to flat against the wall */
function shutters(w, h, swung) {
  const pile = new Pile(), wide = w / 2 + 0.03, high = h + 0.06
  swung.forEach((share, k) => {
    const side = k ? 1 : -1, a = PI * share, c = cos(a), s = sin(a), own = new Pile()
    if (share > 0.5) leaf(own, wide, high, ([u, y, v]) => [u, y, -v])
    else leaf(own, wide, high, p => p)
    const flips = (share > 0.5) !== (side > 0)
    if (flips) own.index = own.index.map((_, i, all) => all[i - i % 3 + [0, 2, 1][i % 3]])
    pour(pile, own, ([u, y, v]) => [side * (w / 2 + 0.03 - u * c + v * s), y - 0.03, 0.075 + u * s + v * c])
  })
  return pile
}

const flower = [[0.62, 0.02, 0.03], [0.70, 0.05, 0.16], [0.66, 0.02, 0.02], [0.75, 0.30, 0.34]]
/** a trough of geraniums: leaves and blossoms are small flat scraps turned every way */
function flowers(wide, seed) {
  const pile = new Pile(), random = chance(seed), scrap = (x, y, z, r, mark, colour) => {
    const a = 2 * PI * random(), b = (random() - 0.4) * 1.9, u = [cos(a) * r, 0, sin(a) * r], v = [-sin(a) * sin(b) * r, cos(b) * r, cos(a) * sin(b) * r]
    pile.mark = mark
    pile.of(LEAF, colour).face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * u[0] + j * v[0], y + i * u[1] + j * v[1], z + i * u[2] + j * v[2]]), [[0, 0], [1, 0], [1, 1], [0, 1]])
  }
  pile.of(METAL, [0.33, 0.115, 0.055]).box(-wide / 2, 0, 0.02, wide / 2, 0.15, 0.20).box(-wide / 2 - 0.012, 0.15, 0.008, wide / 2 + 0.012, 0.18, 0.212)
  pile.of(METAL, [0.055, 0.038, 0.026]).box(-wide / 2 + 0.015, 0.16, 0.035, wide / 2 - 0.015, 0.184, 0.185, { back: false, bottom: false })
  pile.of(METAL, IRON)
  for (const s of [-1, 1]) pile.bar([s * wide * 0.36, 0.07, 0], [s * wide * 0.36, 0.07, 0.225], 0.006, 6).bar([s * wide * 0.36, 0.07, 0.225], [s * wide * 0.36, -0.10, 0], 0.006, 6)
  for (let i = 0; i < 95 * wide; i++) {
    const x = (random() - 0.5) * wide * 1.06, hang = random() ** 2, z = 0.09 + 0.17 * hang + 0.04 * random(), y = 0.20 + 0.20 * random() * (1 - hang) - 0.30 * hang * random(), g = 0.6 + 0.6 * random()
    scrap(x, y, z, 0.038 + 0.022 * random(), BROADLEAF, [0.075 * g, 0.150 * g, 0.030 * g])
  }
  const own = flower[Math.floor(random() * flower.length)]
  for (let i = 0; i < 26 * wide; i++) {
    const x = (random() - 0.5) * wide, y = 0.26 + 0.18 * random(), z = 0.10 + 0.16 * random()
    for (let k = 0; k < 3; k++) scrap(x + 0.03 * (random() - 0.5), y + 0.03 * (random() - 0.5), z + 0.03 * random(), 0.024 + 0.014 * random(), PETALS, own.map(v => v * (0.75 + 0.4 * random())))
  }
  pile.mark = 0
  return pile
}

const BALUSTER = [[0, 0.052], [0.045, 0.052], [0.05, 0.040], [0.065, 0.032], [0.09, 0.030], [0.11, 0.036], [0.125, 0.030], [0.16, 0.036], [0.20, 0.047], [0.25, 0.055], [0.29, 0.053], [0.34, 0.043], [0.40, 0.033], [0.47, 0.027], [0.53, 0.026], [0.55, 0.034], [0.565, 0.028], [0.59, 0.036], [0.605, 0.050], [0.66, 0.050]]
function balcony(wide, plain) {
  const pile = new Pile(), out = 0.72, x = wide / 2
  pile.of(STONE, [0.93, 0.92, 0.88]).box(-x, -0.17, 0, x, -0.05, out, { back: false }).box(-x + 0.03, -0.23, 0, x - 0.03, -0.17, out - 0.05, { back: false })
  for (const s of [-1, 1]) {
    const at = s * (x - 0.22)
    pile.box(at - 0.10, -0.62, 0, at + 0.10, -0.23, 0.20, { back: false }).box(at - 0.10, -0.42, 0.20, at + 0.10, -0.23, out - 0.16, { back: false })
  }
  pile.box(-x, -0.05, out - 0.15, x, 0.03, out, { back: true }).box(-x - 0.02, 0.68, out - 0.17, x + 0.02, 0.80, out + 0.02)
  for (const s of [-1, 1]) pile.box(s * x - 0.075, -0.05, out - 0.15, s * x + 0.075, 0.68, out).box(s * x - 0.07, 0.69, 0, s * x + 0.07, 0.79, out - 0.15, { back: false }).box(s * x - 0.05, -0.05, 0.03, s * x + 0.05, 0.69, 0.12)
  const many = Math.round((wide - 0.2) / 0.165)
  for (let k = 0; k < many; k++) {
    const at = -x + 0.1 + (k + 0.5) * (wide - 0.2) / many
    if (plain) pile.box(at - 0.035, 0.03, out - 0.11, at + 0.035, 0.68, out - 0.04, { back: false, bottom: false })
    else pile.turned(at, out - 0.075, BALUSTER.map(([y, r]) => [y + 0.025, r]), 12)
  }
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) pile.box(s * x - 0.03, -0.05, 0.19 + k * 0.15, s * x + 0.03, 0.69, 0.25 + k * 0.15, { back: false, bottom: false })
  return pile
}

function windowOf(name, plain) {
  const shape = SHAPES[name], { w, h } = shape, pile = new Pile()
  surround(pile, plain && name === 'gothic' ? { ...shape, within: shape.cut } : shape)
  if (name === 'gothic') {
    pile.of(STONE, [0.95, 0.94, 0.91])
    if (!plain) for (const s of [-1, 1]) pile.turned(s * (w / 2 + 0.055), 0.03, [[0, 0.075], [0.07, 0.075], [0.10, 0.05], [1.42, 0.047], [1.45, 0.06], [1.58, 0.088], [1.66, 0.088]], 18)
    pile.turned(0, 0.02, [[h + 0.20, 0.05], [h + 0.27, 0.07], [h + 0.34, 0.03], [h + 0.42, 0.055], [h + 0.49, 0.004]], 12)
  }
  sill(pile, w)
  if (name === 'tall' || name === 'low') crown(pile, w, h)
  if (plain) pane(pile, w, 0, h, RECESS + 0.02)
  else casement(pile, w, h, name === 'low' ? 2 : name === 'gothic' ? 4 : 3)
  if (name === 'barred') {
    pile.of(METAL, IRON)
    for (let k = 1; k < 5; k++) pile.box(-w / 2 + w * k / 5 - 0.011, 0, 0.0, -w / 2 + w * k / 5 + 0.011, h, 0.022, { bottom: false })
    for (let k = 1; k < 5; k++) pile.box(-w / 2, h * k / 5 - 0.011, 0.012, w / 2, h * k / 5 + 0.011, 0.034, { bottom: false })
  }
  return pile
}

function ring(pile, [x, y, z], r, thick) {
  const rows = Array.from({ length: 21 }, (_, i) => { const a = 2 * PI * i / 20; return Array.from({ length: 9 }, (_, k) => { const b = 2 * PI * k / 8, q = r + thick * cos(b); return [x + q * cos(a), y + q * sin(a), z + thick * sin(b)] }) })
  pile.of(METAL, IRON).sheet(rows.reverse(), true)
}
function knob(pile, x, y, z, r) {
  pile.sheet([[r, 0], [0.8 * r, 0.5 * r], [0.4 * r, 0.75 * r], [0.001, 0.8 * r]].map(([q, up]) => Array.from({ length: 9 }, (_, k) => [x + q * cos(PI * k / 4), y + q * sin(PI * k / 4), z + up])), true)
}
/** a door from the water: an arch of stone, double leaves under an iron fan, and steps going down below the tide */
function gate(plain) {
  const shape = SHAPES.gate, { w, h, cut, rim } = shape, pile = new Pile(), spring = h - w / 2, deep = -0.42
  surround(pile, shape, deep)
  pile.of(STONE, [0.90, 0.89, 0.85])
  for (const s of [-1, 1]) pile.box(s * (w / 2 + rim / 2) - rim / 2 - 0.03, spring - 0.08, 0, s * (w / 2 + rim / 2) + rim / 2 + 0.03, spring + 0.08, 0.10, { back: false }).box(s * (w / 2 + rim / 2) - rim / 2 - 0.03, -0.1, 0, s * (w / 2 + rim / 2) + rim / 2 + 0.03, 0.34, 0.09, { back: false })
  pile.box(-0.13, h - 0.03, 0.02, 0.13, h + rim + 0.10, 0.13, { back: false })
  pile.of(WOOD, WHITE)
  for (const s of [-1, 1]) {
    const x0 = Math.min(s * 0.01, s * w / 2), x1 = Math.max(s * 0.01, s * w / 2)
    pile.of(WOOD, WHITE).box(x0, 0.02, deep, x1, spring, deep + 0.05, { back: false })
    if (!plain) for (const [a, b] of [[0.08, 0.28], [0.34, 0.62], [0.68, 0.95]]) pile.of(WOOD, [0.8, 0.8, 0.8]).box(x0 + 0.13, spring * a, deep + 0.05, x1 - 0.13, spring * b, deep + 0.075, { back: false })
  }
  pile.of(STONE, [0.9, 0.89, 0.85]).box(-w / 2, spring - 0.05, deep, w / 2, spring + 0.05, deep + 0.09, { back: false })
  pane(pile, w, spring, h, deep + 0.01)
  pile.of(METAL, IRON)
  if (!plain) for (let k = 0; k <= 8; k++) { const a = PI * k / 8, r = w / 2 - 0.01; pile.bar([0.14 * cos(a), spring + 0.05 + 0.14 * sin(a), deep + 0.06], [r * cos(a), spring + 0.02 + (r - 0.02) * sin(a), deep + 0.06], 0.012, 4) }
  if (!plain) {
    for (const s of [-1, 1]) {
      pile.of(METAL, [0.34, 0.22, 0.065]).turned(s * 0.22, deep + 0.098, [[1.15, 0.004], [1.16, 0.026], [1.18, 0.034], [1.20, 0.026], [1.21, 0.004]], 14)
      ring(pile, [s * 0.22, 1.10, deep + 0.112], 0.062, 0.009)
      pile.of(METAL, IRON)
      for (const y of [0.18, 0.92]) pile.box(Math.min(s * 0.34, s * w / 2), spring * y - 0.022, deep + 0.05, Math.max(s * 0.34, s * w / 2), spring * y + 0.022, deep + 0.084, { back: false })
      for (const y of [0.18, 0.92]) for (const x of [0.40, 0.58, 0.76, 0.90]) knob(pile, s * x, spring * y, deep + 0.084, 0.011)
    }
    pile.of(METAL, IRON).box(0.05, 1.28, deep + 0.05, 0.085, 1.36, deep + 0.055, { back: false })
    for (const x of [-w / 2 - 0.5, w / 2 + 0.5]) {
      ring(pile, [x, 0.42, 0.045], 0.052, 0.009)
      pile.box(x - 0.04, 0.435, 0, x + 0.04, 0.515, 0.014, { back: false }).box(x - 0.012, 0.455, 0.014, x + 0.012, 0.485, 0.058, { back: false })
    }
  }
  pile.of(STONE, [0.86, 0.85, 0.80])
  for (let k = 0; k < 6; k++) pile.box(-w / 2 - rim - 0.12, -1.6, 0, w / 2 + rim + 0.12, -0.02 - k * 0.19, 0.12 + 0.20 * k, { back: false, bottom: false })
  return pile
}
function door(plain) {
  const shape = SHAPES.door, { w, h } = shape, pile = new Pile(), deep = -0.24
  surround(pile, shape, deep)
  pile.of(STONE, [0.92, 0.91, 0.87]).box(-w / 2 - 0.24, h + 0.17, 0, w / 2 + 0.24, h + 0.26, 0.14, { back: false }).box(-w / 2 - 0.30, h + 0.26, 0, w / 2 + 0.30, h + 0.31, 0.21, { back: false }).box(-w / 2 - 0.2, -0.25, 0, w / 2 + 0.2, 0.0, 0.30, { back: false })
  pile.of(WOOD, WHITE).box(-w / 2, 0, deep, w / 2, h - 0.46, deep + 0.05, { back: false })
  if (!plain) for (const [a, b] of [[0.06, 0.30], [0.36, 0.62], [0.68, 0.95]]) for (const s of [-1, 1]) pile.of(WOOD, [0.78, 0.78, 0.78]).box(s * w / 4 - 0.19, (h - 0.46) * a, deep + 0.05, s * w / 4 + 0.19, (h - 0.46) * b, deep + 0.075, { back: false })
  pile.of(METAL, [0.45, 0.30, 0.08]).turned(0.36, deep + 0.10, [[1.0, 0.002], [1.01, 0.03], [1.05, 0.036], [1.09, 0.03], [1.10, 0.002]], 14)
  if (!plain) { pile.of(METAL, [0.30, 0.20, 0.06]).box(-0.16, 1.02, deep + 0.075, 0.16, 1.075, deep + 0.084, { back: false }); pile.of(METAL, IRON).box(-0.145, 1.034, deep + 0.084, 0.145, 1.061, deep + 0.086, { back: false }) }
  pile.of(WOOD, [0.8, 0.8, 0.8]).box(-w / 2, h - 0.50, deep, w / 2, h - 0.44, deep + 0.09, { back: false })
  pane(pile, w, h - 0.44, h, deep + 0.02)
  return pile
}

/** the chimneys of Venice, whose pots widen upwards to catch sparks */
function chimney(kind) {
  const whole = new Pile(), pile = new Pile().of(PLASTER, [0.42, 0.22, 0.14], 0.4, 0.45), r = 0.29
  if (kind === 0) {
    pile.box(-r, -1.6, -r, r, 1.5, r, { bottom: false })
    pile.of(STONE, [0.8, 0.77, 0.7]).box(-r - 0.05, 1.42, -r - 0.05, r + 0.05, 1.5, r + 0.05)
    pile.of(PLASTER, [0.46, 0.26, 0.17], 0.7, 0.6).turned(0, 0, [[1.5, 0.27], [1.72, 0.30], [2.45, 0.60], [2.55, 0.62], [2.62, 0.60]], 22)
    pile.of(TILES, WHITE).turned(0, 0, [[2.60, 0.66], [2.64, 0.67], [2.86, 0.30], [2.92, 0.001]], 22)
  } else if (kind === 1) {
    pile.box(-0.36, -1.6, -0.27, 0.36, 1.35, 0.27, { bottom: false })
    for (const x of [-0.31, 0, 0.31]) pile.box(x - 0.05, 1.35, -0.24, x + 0.05, 1.62, 0.24, { bottom: false })
    pile.of(TILES, WHITE)
    for (const s of [-1, 1]) pile.face(s > 0 ? [[-0.47, 1.60, 0.42], [0.47, 1.60, 0.42], [0.47, 1.90, 0], [-0.47, 1.90, 0]] : [[0.47, 1.60, -0.42], [-0.47, 1.60, -0.42], [-0.47, 1.90, 0], [0.47, 1.90, 0]])
    pile.of(BRICK, [0.8, 0.7, 0.65])
    for (const s of [-1, 1]) pile.face(s > 0 ? [[0.45, 1.60, 0.40], [0.45, 1.60, -0.40], [0.45, 1.88, 0]] : [[-0.45, 1.60, -0.40], [-0.45, 1.60, 0.40], [-0.45, 1.88, 0]])
  } else {
    pile.box(-r, -1.6, -r, r, 1.9, r, { bottom: false })
    pile.of(PLASTER, [0.50, 0.30, 0.20], 0.2, 0.5)
    const at = (s, y) => [[-s, y, s], [s, y, s], [s, y, -s], [-s, y, -s], [-s, y, s]]
    const low = at(r, 1.9), high = at(0.58, 2.62), top = at(0.58, 2.76)
    for (let k = 0; k < 4; k++) pile.face([low[k], low[k + 1], high[k + 1], high[k]]).face([high[k], high[k + 1], top[k + 1], top[k]])
    pile.of(TILES, WHITE)
    const eaves = at(0.66, 2.76), tip = [0, 3.0, 0]
    for (let k = 0; k < 4; k++) pile.face([eaves[k], eaves[k + 1], tip])
  }
  pour(whole, pile, ([x, y, z]) => [0.78 * x, 0.85 * y, 0.78 * z])
  return whole
}

function aerial() {
  const pile = new Pile().of(METAL, [0.30, 0.30, 0.31])
  pile.bar([0, -0.5, 0], [0, 2.6, 0], 0.018, 4).bar([-0.75, 2.35, 0], [0.75, 2.35, 0], 0.012, 4).bar([0, 1.9, -0.4], [0, 1.9, 0.4], 0.010, 4)
  for (let k = 0; k < 9; k++) { const x = -0.7 + k * 0.175, half = 0.16 + 0.018 * k; pile.bar([x, 2.35, -half], [x, 2.35, half], 0.006, 3) }
  return pile
}
/** a wooden terrace standing over the ridge */
function altana() {
  const pile = new Pile().of(WOOD, [0.9, 0.9, 0.9]), w = 1.9, d = 1.5
  for (const x of [-w, 0, w]) for (const z of [-d, d]) pile.box(x - 0.06, -1.9, z - 0.06, x + 0.06, 2.1, z + 0.06)
  pile.box(-w - 0.1, -0.08, -d - 0.1, w + 0.1, 0.02, d + 0.1)
  for (const y of [0.55, 1.05]) { for (const z of [-d, d]) pile.box(-w, y - 0.03, z - 0.03, w, y + 0.03, z + 0.03); for (const x of [-w, w]) pile.box(x - 0.03, y - 0.03, -d, x + 0.03, y + 0.03, d) }
  for (let k = 0; k <= 12; k++) for (const z of [-d, d]) pile.box(-w + k * w / 6 - 0.015, 0, z - 0.015, -w + k * w / 6 + 0.015, 1.05, z + 0.015, { bottom: false })
  for (const x of [-w, 0, w]) pile.box(x - 0.04, 2.02, -d - 0.2, x + 0.04, 2.10, d + 0.2)
  for (let k = 0; k <= 8; k++) pile.box(-w - 0.2, 2.10, -d + k * d / 4 - 0.02, w + 0.2, 2.13, -d + k * d / 4 + 0.02)
  return pile
}
function pipe() { return new Pile().of(METAL, [0.21, 0.115, 0.070]).turned(0, 0.09, [[0, 0.048], [1, 0.048]], 14) }
/** the rose-coloured glass lanterns that hang from walls */
function lantern() {
  const pile = new Pile().of(METAL, IRON)
  const scroll = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = PI * 1.5 * t; return [0, 0.10 + 0.36 * t + 0.05 * sin(a), 0.01 + 0.36 * t ** 1.4] })
  pile.bar([0, 0.42, 0], [0, 0.50, 0.55], 0.014, 10).bar([0, 0.50, 0.55], [0, 0.40, 0.55], 0.008, 8).box(-0.035, 0.02, 0, 0.035, 0.50, 0.012, { back: false })
  for (let i = 0; i < 12; i++) pile.bar(scroll[i], scroll[i + 1], 0.009, 8)
  glazed(pile, 0, 0.55, 0)
  return pile
}
/** the six-sided glass of a lantern in its iron frame, hanging from height `up` + 0.4 */
function glazed(pile, x, z, up) {
  const at = (r, y, k) => [x + r * cos(PI * k / 3), up + y, z + r * sin(PI * k / 3)]
  for (let k = 0; k < 6; k++) {
    pile.of(CLOTH, [0.74, 0.36, 0.36]).face([at(0.100, 0, k + 1), at(0.100, 0, k), at(0.150, 0.28, k), at(0.150, 0.28, k + 1)])
    pile.of(METAL, IRON).bar(at(0.103, 0, k), at(0.153, 0.28, k), 0.0065, 6).bar(at(0.103, 0, k), at(0.103, 0, k + 1), 0.0075, 6).bar(at(0.155, 0.28, k), at(0.155, 0.28, k + 1), 0.0085, 6)
    pile.face([at(0.172, 0.285, k + 1), at(0.172, 0.285, k), at(0.055, 0.365, k), at(0.055, 0.365, k + 1)])
    for (const s of [0, 1]) knob(pile, ...at(0.158, 0.30, k + 0.5 * s), 0.010)
  }
  pile.turned(x, z, [[up + 0.355, 0.055], [up + 0.385, 0.050], [up + 0.40, 0.020], [up + 0.425, 0.026], [up + 0.45, 0.003]], 12).turned(x, z, [[up - 0.075, 0.002], [up - 0.06, 0.018], [up - 0.04, 0.014], [up - 0.015, 0.075], [up + 0.005, 0.104]], 12)
}
/** a street lamp: one lantern held high and three about it on scrolled arms, over a fluted foot of cast iron */
function lamp() {
  const pile = new Pile().of(METAL, IRON)
  pile.turned(0, 0, [[0, 0.21], [0.10, 0.21], [0.13, 0.16], [0.30, 0.13], [0.55, 0.12], [0.60, 0.145], [0.66, 0.09], [0.80, 0.062], [1.7, 0.050], [1.74, 0.075], [1.80, 0.050], [2.65, 0.040], [2.70, 0.070], [2.76, 0.040], [3.18, 0.030], [3.22, 0.055], [3.26, 0.030], [3.30, 0.020]], 18)
  glazed(pile, 0, 0, 3.36)
  for (let k = 0; k < 3; k++) {
    const a = 2 * PI * k / 3 + 0.5, c = cos(a), s = sin(a), arm = Array.from({ length: 15 }, (_, i) => { const t = i / 14, out = 0.04 + 0.46 * t, y = 2.70 - 0.17 * sin(PI * t) + 0.14 * t; return [c * out, y, s * out] })
    for (let i = 0; i < 14; i++) pile.of(METAL, IRON).bar(arm[i], arm[i + 1], 0.013, 8)
    glazed(pile, c * 0.50, s * 0.50, 2.91)
  }
  return pile
}
/** the ends of a metre of roof tiles as seen from below the eaves: hollow ones laid between round ones */
function tiles() {
  const pile = new Pile(), many = 6, step = 1 / many, arc = (x, y, r, from, to, z) => Array.from({ length: 9 }, (_, i) => { const a = from + (to - from) * i / 8; return [x + r * cos(a), y + 0.82 * r * sin(a), z] })
  for (let k = 0; k < many; k++) {
    const x = -0.5 + (k + 0.5) * step, tone = 0.62 + 0.38 * ((k * 0.618) % 1), out = 0.11 + 0.025 * ((k * 0.37) % 1)
    pile.of(TILES, [tone, tone, tone], 0.3)
    pile.sheet([arc(x, 0.012, 0.074, PI, 0, out).map(([a, b, c]) => [a, b, c]), arc(x, 0.10, 0.074, PI, 0, -0.24)])
    pile.sheet([arc(x, 0.012, 0.058, 0, PI, out), arc(x, 0.10, 0.058, 0, PI, -0.24)])
    const rim = arc(x, 0.012, 0.074, PI, 0, out), core = arc(x, 0.012, 0.058, PI, 0, out)
    for (let i = 0; i < 8; i++) pile.face([core[i], core[i + 1], rim[i + 1], rim[i]])
    const u = x + step / 2, pan = arc(u, 0.045, 0.080, PI, 2 * PI, out - 0.03), back_ = arc(u, 0.133, 0.080, PI, 2 * PI, -0.24)
    pile.sheet([back_, pan])
    pile.sheet([pan, back_])
  }
  return pile
}
/** the iron that ties a wall to its floors, a vent, and a lead box with its cable: what gathers on old walls */
function anchor() {
  const pile = new Pile().of(METAL, [0.060, 0.040, 0.030])
  pile.box(-0.022, -0.34, 0, 0.022, 0.34, 0.030, { back: false })
  knob(pile, 0, 0, 0.03, 0.035)
  return pile
}
function vent() {
  const pile = new Pile().of(STONE, [0.86, 0.85, 0.80])
  for (const [x0, y0, x1, y1] of [[-0.17, -0.12, 0.17, -0.09], [-0.17, 0.09, 0.17, 0.12], [-0.17, -0.09, -0.14, 0.09], [0.14, -0.09, 0.17, 0.09]]) pile.box(x0, y0, 0, x1, y1, 0.022, { back: false })
  pile.of(METAL, [0.010, 0.010, 0.010]).face([[-0.14, -0.09, 0.004], [0.14, -0.09, 0.004], [0.14, 0.09, 0.004], [-0.14, 0.09, 0.004]])
  pile.of(METAL, [0.16, 0.13, 0.10])
  for (let k = 0; k < 5; k++) pile.box(-0.14, -0.075 + 0.035 * k, 0.004, 0.14, -0.062 + 0.035 * k, 0.018, { back: false })
  return pile
}
function meter() {
  const pile = new Pile().of(METAL, [0.27, 0.265, 0.25])
  pile.box(-0.17, -0.24, 0, 0.17, 0.24, 0.11, { back: false }).box(-0.185, 0.24, 0, 0.185, 0.262, 0.125, { back: false })
  pile.of(METAL, [0.20, 0.195, 0.185]).box(-0.145, -0.215, 0.11, 0.145, 0.215, 0.116, { back: false })
  pile.of(METAL, [0.05, 0.05, 0.05])
  knob(pile, 0.11, 0, 0.116, 0.013)
  for (const x of [-0.08, 0.02]) {
    let from = [x, 0.26, 0.03]
    for (let k = 1; k <= 12; k++) { const to = [x + 0.012 * sin(k * 1.9 + x * 30), 0.26 + 0.22 * k, 0.016]; pile.bar(from, to, 0.008, 6); from = to }
  }
  return pile
}

/** washing on a line between two pulleys, five metres of it */
function washing(seed) {
  const pile = new Pile(), random = chance(seed), sag = x => -0.09 * (1 - (x / 2.6) ** 2)
  pile.of(METAL, [0.5, 0.5, 0.48])
  for (let k = 0; k < 8; k++) { const a = -2.6 + k * 0.65, b = a + 0.65; pile.bar([a, sag(a), 0], [b, sag(b), 0], 0.005, 3) }
  let x = -2.3
  while (x < 2.1) {
    const wide = 0.35 + 0.65 * random(), long = wide > 0.75 ? 0.9 + 0.5 * random() : 0.45 + 0.4 * random(), hues = [[0.82, 0.82, 0.80], [0.80, 0.80, 0.78], [0.10, 0.18, 0.38], [0.55, 0.12, 0.10], [0.40, 0.55, 0.62], [0.75, 0.62, 0.30], [0.12, 0.12, 0.13]], hue = hues[Math.floor(random() * hues.length)], folds = 26, seedling = 9 * random(), at = (i, y) => { const s = i / folds, u = x + wide * s; return [u - 0.03 * y * (s - 0.5), sag(u) - y * long - 0.012 * (1 - y) * sin(PI * s * 3) ** 2, (0.030 * sin(s * 11 + seedling) + 0.014 * sin(s * 27 + 2 * seedling)) * (0.25 + y) + 0.05 * y * y * sin(seedling + 2 * s)] }
    pile.of(CLOTH, hue)
    const drops = [1, 0.985, 0.8, 0.6, 0.4, 0.2, 0].map(y => Array.from({ length: folds + 1 }, (_, i) => at(i, y)))
    pile.sheet(drops).sheet(drops.map(row => [...row].reverse()))
    pile.of(WOOD, [0.62, 0.46, 0.28])
    for (const s of [0.06, 0.94]) { const u = x + wide * s; pile.box(u - 0.006, sag(u) - 0.035, -0.012, u + 0.006, sag(u) + 0.03, 0.012) }
    x += wide + 0.05 + 0.12 * random()
  }
  return pile
}

/** a garden tree: a leaning trunk, boughs, and clumps of leaves about their ends */
function tree(seed, leaves = 520, big = 1) {
  const pile = new Pile(), random = chance(seed), high = 5.2 + 2.6 * random(), clumps = []
  pile.of(METAL, [0.075, 0.058, 0.042]).bar([0, -0.3, 0], [0.2, high * 0.45, 0.1], 0.13, 14)
  for (let k = 0; k < 9; k++) {
    const a = 2 * PI * (k * 0.382 + 0.1 * random()), out = 1.0 + 1.3 * random(), y = high * (0.55 + 0.42 * k / 9), end = [0.2 + out * cos(a) * (1.25 - 0.6 * k / 9), y, 0.1 + out * sin(a) * (1.25 - 0.6 * k / 9)]
    pile.of(METAL, [0.075, 0.058, 0.042]).bar([0.2, high * (0.30 + 0.35 * k / 9), 0.1], end, 0.045, 8)
    clumps.push([...end, 0.85 + 0.5 * random()])
  }
  clumps.push([0.2, high * 0.92, 0.1, 1.2], [0.2, high * 0.7, 0.1, 1.3])
  for (const [x, y, z, r] of clumps) for (let i = 0; i < leaves; i++) {
    const a = 2 * PI * random(), v = 2 * random() - 1, q = sqrt(1 - v * v), far = r * (0.55 + 0.5 * random()), n = [q * cos(a), v, q * sin(a)], s = big * (0.050 + 0.034 * random()), b = 2 * PI * random(), g = (0.45 + 0.6 * random()) * (0.75 + 0.35 * v)
    const side = [-sin(a) * cos(b) - v * cos(a) * sin(b), q * sin(b), cos(a) * cos(b) - v * sin(a) * sin(b)], up = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]]
    pile.mark = BROADLEAF
    pile.of(LEAF, [0.066 * g, 0.108 * g, 0.026 * g]).face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i_, j]) => [0, 1, 2].map(c => [x, y * 1, z][c] + far * n[c] * (c === 1 ? 0.75 : 1) + s * (i_ * side[c] + j * up[c]))), [[0, 0], [1, 0], [1, 1], [0, 1]])
  }
  return pile
}

const wide = 1.42
/** every small thing the houses are fitted with, close to and from further off */
export function createParts() {
  const parts = {}
  for (const name of ['tall', 'low', 'barred', 'arched', 'gothic']) parts[name] = [windowOf(name, false), windowOf(name, true)]
  parts.gate = [gate(false), gate(true)]
  parts.door = [door(false), door(true)]
  for (const name of ['tall', 'low', 'arched']) for (const [state, open] of [['Open', [1, 1]], ['Shut', [0, 0]], ['Ajar', [0.62, 0.93]]]) {
    const { w, h } = SHAPES[name], pile = shutters(w, name === 'arched' ? h - w / 2 : h, open)
    parts[name + state] = [pile, pile]
  }
  parts.balcony = [balcony(wide, false), balcony(wide, true)]
  for (const k of [0, 1, 2]) parts[`flowers${k}`] = [flowers(1.02, 31 + k), null]
  for (const k of [0, 1, 2]) parts[`chimney${k}`] = [chimney(k), chimney(k)]
  parts.aerial = [aerial(), null]
  parts.altana = [altana(), altana()]
  parts.pipe = [pipe(), null]
  parts.lantern = [lantern(), null]
  parts.lamp = [lamp(), lamp()]
  parts.tiles = [tiles(), null]
  parts.anchor = [anchor(), null]
  parts.vent = [vent(), null]
  parts.meter = [meter(), null]
  for (const k of [0, 1, 2]) parts[`washing${k}`] = [washing(5 + 7 * k), washing(5 + 7 * k)]
  for (const k of [0, 1, 2]) parts[`tree${k}`] = [tree(61 + k), tree(61 + k, 150, 1.85)]
  return parts
}
