import { loft, steps } from './loft.js'
import { DECK as TOP, GALLERY, HALF, HANGAR, LIFTS, LIFT_DEEP, LINTEL, TRANSOM, breadth, edge, keel, liftAt, outlineOf, rim, stem } from './flattop-plan.js'
import { CANVAS, DECK, FLIGHT, GRATING, HULL, LIT, METAL, PAINT, RUBBER, at, chance } from './steel.js'

export const HAZE = 0x868d90, PALE = 0x9aa1a3, DARK = 0x3c4245, SOOT = 0x15181a, NONSKID = 0x3a3b3b, WHITE = 0xd6d8d4, STEEL = 0xa3a7a6, LAMP = 0xffe6bd, YELLOW = 0xd9a312, RED = 0xa3190f, BLUE = 0x1c4f8f
const X = at(1, 0, 0), Y = at(0, 1, 0), Z = at(0, 0, 1), HERE = at(0, 0, 0)
const SLAB = 0.9, INSET = 2.4, FORE = 60, SIDES = [-1, 1]
const LEVELS = [-11.3, -11.1, -10.4, -9.2, -7.6, -6, -4, -2.4, -1.2, 0, 0.9, 2, 3.4, 5, 6.8, HANGAR, 10.6, 12.8, LINTEL, GALLERY]
const hangarStops = LIFTS.flatMap(({ from, to }) => [from + 1.2, to - 1.2])
const stations = (from, to, step, extra = []) => [...new Set([...steps(from, to, Math.ceil(Math.abs(to - from) / step)), ...extra.filter(x => x > Math.min(from, to) && x < Math.max(from, to))])].sort((a, b) => b - a)
export const wallAt = (x, side) => Math.max(edge(x, side) - INSET, Math.min(breadth(x, GALLERY), edge(x, side) - 0.6))
const overBay = (x, side) => LIFTS.some(lift => lift.side === side && x > lift.from + 1.1 && x < lift.to - 1.1)

function shell(s) {
  const fore = steps(0, 1, 40).map(t => t ** 1.7).reverse(), aft = stations(FORE, TRANSOM, 5, [...hangarStops, -160.2, -159, -157])
  for (const side of SIDES) {
    const spot = (x, y) => at(x, y < 0 ? y * keel(x) / -11.3 : y, side * Math.max(breadth(x, y), 0.03))
    loft(s, HERE, fore.map((_, k) => LEVELS.map(y => spot(stem(y) - (stem(y) - FORE) * fore[fore.length - 1 - k], y))), HAZE, { kind: HULL, broad: true })
    const openings = (k, i) => overBay((aft[k] + aft[k + 1]) / 2, side) && LEVELS[i] >= HANGAR && LEVELS[i] < LINTEL
    loft(s, HERE, aft.map(x => LEVELS.map(y => spot(x, y))), HAZE, { kind: HULL, broad: true, skip: openings })
  }
  loft(s, HERE, stations(150, TRANSOM, 8).map(x => SIDES.map(side => at(x, keel(x), side * breadth(x, -11.29)))), HAZE, { kind: HULL, about: at(0, 9, 0) })
  transom(s)
}

function transom(s) {
  const rows = LEVELS.filter(y => y <= HANGAR), low = keel(TRANSOM)
  const line = y => [-1, -0.5, 0, 0.5, 1].map(f => at(TRANSOM, y < 0 ? y * low / -11.3 : y, f * breadth(TRANSOM, y)))
  loft(s, HERE, rows.map(line), HAZE, { kind: HULL, broad: true })
  for (const side of SIDES) loft(s, HERE, [HANGAR, 12, GALLERY].map(y => [11.5, breadth(TRANSOM, y)].map(z => at(TRANSOM, y, side * z))), HAZE, { kind: HULL })
  s.use(PAINT, 0.4).block([TRANSOM, GALLERY - 0.9, -11.5], [TRANSOM + 0.4, GALLERY, 11.5], HAZE)
}

const flareAt = (x, side, low) => {
  const out = wallAt(x, side), inner = breadth(x, low), reach = Math.max(out, breadth(x, GALLERY) + 0.02)
  return [[inner - 0.1, low], [inner + (reach - inner) * 0.94, 13.6], [reach, 14.6], [reach, GALLERY]].map(([z, y]) => at(x, y, side * z))
}

export const SPONSONS = [[92, 31, 1, 6.2], [7, -14, 1, 6.2], [-38, -95, 1, 6.2], [-119, -152, 1, 7], [84, -101, -1, 4.6], [-125, -152, -1, 7]]
function sponsons(s) {
  for (const [fore, aft, side, low] of SPONSONS) {
    const rows = stations(fore, aft, 5, [62, 72, 88, -100, -126, -128, -131]).map(x => flareAt(x, side, low))
    loft(s, HERE, rows, HAZE, { kind: HULL, broad: true })
    for (const x of [fore, aft]) {
      const [a, b, c, d] = flareAt(x, side, low), inward = at(x, GALLERY, side * (breadth(x, low) - 0.4))
      s.use(PAINT, 0.4).face(...((x === fore) === side > 0 ? [a, b, d, inward] : [inward, d, b, a]), HAZE)
      s.face(b, c, d, d.clone().add(at(0, 0, -side * 0.01)), HAZE)
    }
  }
}

function gallery(s) {
  for (const side of SIDES) {
    const xs = stations(HALF - 3.4, -HALF + 4, 5, [...outlineOf(side).map(([x]) => x), ...LIFTS.flatMap(({ from, to }) => [from, to])])
    xs.slice(1).forEach((b, k) => {
      const a = xs[k], bay = liftAt((a + b) / 2, side), wall = x => bay ? edge(x, side) - LIFT_DEEP : wallAt(x, side), brim = x => bay ? wall(x) : edge(x, side)
      const quad = (y0, z0, y1, z1) => { const p = [at(a, y0, side * z0(a)), at(b, y0, side * z0(b)), at(b, y1, side * z1(b)), at(a, y1, side * z1(a))]; s.face(...(side > 0 ? p.reverse() : p), HAZE) }
      s.use(PAINT, 0.35)
      quad(bay ? LINTEL : GALLERY - 0.02, wall, TOP - SLAB, wall)
      quad(TOP - SLAB, brim, TOP - 0.02, brim)
      if (!bay) {
        s.face(...(side > 0 ? [at(a, TOP - SLAB, wall(a)), at(b, TOP - SLAB, wall(b)), at(b, TOP - SLAB, brim(b)), at(a, TOP - SLAB, brim(a))] : [at(a, TOP - SLAB, -brim(a)), at(b, TOP - SLAB, -brim(b)), at(b, TOP - SLAB, -wall(b)), at(a, TOP - SLAB, -wall(a))]), HAZE)
        const hull = x => Math.min(breadth(x, GALLERY), wall(x))
        s.face(at(a, GALLERY, side * hull(a)), at(b, GALLERY, side * hull(b)), at(b, GALLERY, side * wall(b)), at(a, GALLERY, side * wall(a)), HAZE)
      }
    })
    for (const { from, to } of LIFTS.filter(lift => lift.side === side)) for (const x of [from, to]) {
      s.face(at(x, GALLERY - 0.6, side * 20), at(x, GALLERY - 0.6, side * wallAt(x, side)), at(x, TOP - SLAB, side * wallAt(x, side)), at(x, TOP - SLAB, side * 20), HAZE)
      s.face(at(x, TOP - SLAB, side * (edge(x, side) - LIFT_DEEP)), at(x, TOP - SLAB, side * edge(x, side)), at(x, TOP - 0.02, side * edge(x, side)), at(x, TOP - 0.02, side * (edge(x, side) - LIFT_DEEP)), HAZE)
    }
  }
}

const RAMP = 4.6, sagAt = x => Math.max(-HALF + RAMP - x, 0) ** 2 * 0.045
function flightDeck(s) {
  const xs = stations(HALF, -HALF, 4, [...outlineOf(1), ...outlineOf(-1)].map(([x]) => x).concat(LIFTS.flatMap(({ from, to }) => [from, to]), -HALF + 1, -HALF + 2, -HALF + 3, -HALF + RAMP))
  s.use(FLIGHT, 0.4)
  const nose = x => Math.max(x - HALF + 0.5, 0) ** 2 * 0.5
  xs.slice(1).forEach((b, k) => {
    const a = xs[k], mid = (a + b) / 2, port = x => liftAt(mid, -1) ? LIFT_DEEP - edge(x, -1) : -edge(x, -1), star = x => liftAt(mid, 1) ? edge(x, 1) - LIFT_DEEP : edge(x, 1), y = x => TOP - sagAt(x) - nose(x)
    for (let i = 0; i < 8; i++) {
      const z = (x, f) => port(x) + (star(x) - port(x)) * f / 8
      s.face(at(b, y(b), z(b, i)), at(b, y(b), z(b, i + 1)), at(a, y(a), z(a, i + 1)), at(a, y(a), z(a, i)), NONSKID)
    }
  })
  s.use(PAINT, 0.45)
  const bow = [[HALF, TOP - 0.12], [HALF + 0.12, TOP - 0.5], [HALF + 0.05, TOP - 1.2], [HALF - 0.5, GALLERY + 0.2], [HALF - 1.4, GALLERY - 0.5], [HALF - 5.2, GALLERY - 0.5]]
  const wide = 12.6
  loft(s, HERE, bow.map(([x, y]) => steps(-wide, wide, 8).map(z => at(x, y, z))), HAZE, { kind: PAINT, broad: true, about: at(HALF - 9, 18, 0) })
  for (const side of SIDES) loft(s, HERE, bow.map(([x, y]) => [at(x, y, side * wide), at(HALF - 6, y, side * edge(HALF - 6, side))]), HAZE, { kind: PAINT, about: at(HALF - 9, 18, 0) })
  const stern = [[-HALF, TOP - 0.95], [-HALF + 0.1, TOP - 1.7], [-HALF + 3.6, GALLERY]]
  loft(s, HERE, stern.map(([x, y]) => [at(x, y, -20.5), at(x, y, 18.6)]), HAZE, { kind: PAINT, broad: true, about: at(-HALF + 9, 18, 0) })
  for (const [z, side] of [[20.5, -1], [18.6, 1]]) s.face(...[at(-HALF + 5, GALLERY, side * z), at(-HALF + 5, TOP - 0.1, side * (z + 0.4)), at(-HALF, TOP - 0.95, side * z), at(-HALF, TOP - 1.7, side * z)], HAZE)
  s.face(at(-HALF + 4, GALLERY, -21.5), at(-HALF + 4, GALLERY, 19.5), at(TRANSOM + 1, GALLERY, 19.5), at(TRANSOM + 1, GALLERY, -21.5), HAZE)
}

function lifts(s) {
  for (const { from, to, side } of LIFTS) {
    const a = from + 0.12, b = to - 0.12, inner = x => side * (edge(x, side) - LIFT_DEEP + 0.12), outer = x => side * edge(x, side), y = TOP - 0.01
    s.use(FLIGHT, 0.5)
    const top = [at(b, y, inner(b)), at(b, y, outer(b)), at(a, y, outer(a)), at(a, y, inner(a))]
    s.face(...(side > 0 ? top : top.reverse()), 0x343636)
    s.use(PAINT, 0.5)
    const rimBeam = (p, q) => s.beam(p.setY(TOP - 0.65), q.setY(TOP - 0.65), 0.24, 1.2, HAZE, { capped: true })
    rimBeam(at(a, 0, inner(a)), at(a, 0, outer(a) - side * 0.12))
    rimBeam(at(b, 0, inner(b)), at(b, 0, outer(b) - side * 0.12))
    rimBeam(at(a, 0, outer(a) - side * 0.12), at(b, 0, outer(b) - side * 0.12))
    rimBeam(at(a, 0, inner(a) + side * 0.12), at(b, 0, inner(b) + side * 0.12))
    for (let x = a + 2.4; x < b - 1; x += 2.95) s.beam(at(x, TOP - 0.55, inner(x)), at(x, TOP - 0.55, outer(x) - side * 0.2), 0.16, 0.85, HAZE)
    for (const f of [0.28, 0.55, 0.8]) s.beam(at(a, TOP - 0.7, inner(a) + side * LIFT_DEEP * f), at(b, TOP - 0.7, inner(b) + side * LIFT_DEEP * f), 0.2, 1.1, HAZE)
    for (const x of [a + 3.4, b - 3.4]) {
      const knee = at(x, HANGAR + 3.4, inner(x) + side * 0.5)
      s.beam(knee, at(x, TOP - 1.3, inner(x) + side * 9.4), 0.5, 0.7, HAZE, { capped: true })
      s.beam(at(x, HANGAR + 2.6, inner(x) + side * 0.5), at(x, TOP - 0.8, inner(x) + side * 0.5), 0.55, 0.8, HAZE, { capped: true })
      s.beam(at(x, HANGAR - 4.4, inner(x) + side * 1), at(x, TOP - 1, inner(x) + side * 1), 0.34, 0.34, DARK, { kind: METAL })
    }
    for (const x of [from + 0.4, to - 0.4]) s.beam(at(x, HANGAR - 4.6, side * 20.6), at(x, TOP - 1, side * 20.6), 0.9, 0.9, HAZE, { capped: true })
    s.use(HULL, 0.5).block([from, HANGAR - 0.5, side > 0 ? 20 : -22], [to, HANGAR, side > 0 ? 22 : -20], HAZE)
    for (let x = from + 1; x < to; x += 1.55) s.beam(at(x, HANGAR - 4.4, side * 20.4), at(x, HANGAR - 0.5, side * 21.8), 0.09, 0.5, HAZE)
  }
}

export function hangar(s) {
  const [aft, fore] = [-128, 36], wide = 17.2
  s.use(DECK, 0.3).block([aft, HANGAR - 0.25, -20.2], [fore, HANGAR, 20.2], 0x4b5355)
  s.use(PAINT, 0.2)
  for (let x = aft + 4; x < fore; x += 4) s.block([x - 0.15, LINTEL - 0.75, -20], [x + 0.15, LINTEL, 20], 0xb9bdb8)
  s.block([aft, LINTEL, -20.1], [fore, LINTEL + 0.12, 20.1], 0xc9ccc6)
  for (const x of [aft, fore]) s.block([x - 0.1, HANGAR, -20], [x + 0.1, LINTEL, 20], 0xc3c7c2)
  const inside = side => { const bays = LIFTS.filter(l => l.side === side).map(l => [l.from, l.to]).sort((a, b) => a[0] - b[0]); return [aft, ...bays.flat(), fore] }
  for (const side of SIDES) {
    const walls = inside(side)
    for (let k = 0; k < walls.length; k += 2) s.block([walls[k], HANGAR, side * wide - 0.08], [walls[k + 1], LINTEL, side * wide + 0.08], 0xc3c7c2)
    for (let x = aft + 6; x < fore; x += 8) for (const z of [6, 13]) s.box(x, LINTEL - 0.85, side * z, 2.4, 0.08, 0.3, LAMP, LIT)
  }
  for (const [n, { from, to, side }] of LIFTS.entries()) {
    const shut = n % 2 ? 0.34 : 0.2
    for (const [a, b] of [[from + 1.1, from + 1.1 + (to - from) * shut], [to - 1.1 - (to - from) * shut, to - 1.1]]) {
      s.block([a, HANGAR, side * 19.4 - 0.15], [b, LINTEL, side * 19.4 + 0.15], 0xa4abab)
      for (let x = a + 0.5; x < b; x += 1.1) s.block([x - 0.06, HANGAR, side * 19.6 - 0.15], [x + 0.06, LINTEL, side * 19.6 + 0.15], 0x8d9496)
    }
  }
}

export function mouldHull(s) {
  for (const part of [shell, sponsons, gallery, flightDeck, lifts, hangar]) part(s)
}
