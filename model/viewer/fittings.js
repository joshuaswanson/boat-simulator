import { NAME_REACH, CONTAINERS, CRANES, CROWN, DRAUGHT, DRILL_FLOOR, FLARE, HALF_LONG, HALF_WIDE, LEGS, MAIN_DECK, ROOF, UNDERSIDE, WHEEL, WHEEL_HIGH, edgePanels, mooringLines } from './platform.js'
import { fitBoats } from './lifeboats.js'
import { CANVAS, DECK, GLASS, GRATING, HAZARD, LAGGING, LIT, METAL, PAINT, PIPE, RUBBER, TIMBER, at, chance } from './steel.js'

const YELLOW = 0xd99a12, RED = 0xa3190f, WHITE = 0xd4d6d2, GREY = 0x8f979a, DARK = 0x2e3437, ORANGE = 0xd4500f, GREEN = 0x1f6a44, BLUE = 0x1f4d78, BLACK = 0x15181a, STEEL = 0xa9adab, BRASS = 0x8b6f35, LAMP = 0xffe6bd
const X = at(1, 0, 0), Y = at(0, 1, 0), Z = at(0, 0, 1)

export function wall(fine, signs, origin, along, long, tall) {
  const out = along.clone().cross(Y).normalize(), point = (u, v, d = 0) => origin.clone().addScaledVector(along, u).addScaledVector(Y, v).addScaledVector(out, d)
  const slab = (s, u0, v0, u1, v1, d0, d1, hex, kind) => {
    const a = point(u0, (v0 + v1) / 2, (d0 + d1) / 2), b = point(u1, (v0 + v1) / 2, (d0 + d1) / 2)
    s.beam(a, b, d1 - d0, v1 - v0, hex, { capped: true, kind })
  }
  const near = u => { const p = point(u, tall / 2); return fine.near(p.x, p.y, p.z) }
  const taken = [], wanted = [], GAP = 0.08
  const take = (u0, u1, v0, v1) => taken.push([u0, u1, v0, v1])
  const isFree = (u, v, wide, high) => u - wide > 0.1 && u + wide < long - 0.1 && taken.every(([u0, u1, v0, v1]) => u + wide + GAP < u0 || u - wide - GAP > u1 || v + high + GAP < v0 || v - high - GAP > v1)
  const hangSigns = () => {
    for (const [id, u, v, high, d] of wanted.splice(0)) {
      const wide = signs.aspect(id) * high / 2
      const free = Array.from({ length: 81 }, (_, k) => u + 0.1 * Math.ceil(k / 2) * (k % 2 ? -1 : 1)).find(spot => isFree(spot, v, wide, high / 2))
      if (free === undefined) continue
      signs.put(id, point(free, v, d), along, Y, high)
      take(free - wide, free + wide, v - high / 2, v + high / 2)
    }
  }
  return { out, along, long, tall, point, slab, near, take, hangSigns, widthOf: (id, high) => signs.aspect(id) * high, sign: (id, u, v, high, d = 0.05) => wanted.push([id, u, v, high, d]) }
}

export function pierce(s, clear, w, ends, gaps, { low, high, wide }, hex) {
  const edges = [ends[0], ...gaps.flatMap(u => [u - wide / 2, u + wide / 2]), ends[1]]
  s.use(PAINT, 0.25)
  w.slab(s, ends[0], 0, ends[1], low, -0.07, 0, hex)
  w.slab(s, ends[0], high, ends[1], w.tall, -0.07, 0, hex)
  for (let k = 0; k < edges.length; k += 2) w.slab(s, edges[k], low, edges[k + 1], high, -0.07, 0, hex)
  for (const u of gaps) clear.face(w.point(u - wide / 2, low, -0.03), w.point(u + wide / 2, low, -0.03), w.point(u + wide / 2, high, -0.03), w.point(u - wide / 2, high, -0.03), 0xffffff)
}

export const WALL = {
  lamp(w, s, u, v) {
    w.take(u - 0.12, u + 0.12, v - 0.12, v + 0.14)
    w.slab(s, u - 0.09, v - 0.1, u + 0.09, v + 0.12, 0, 0.1, GREY)
    s.pipe(w.point(u, v + 0.02, 0.08), w.point(u, v + 0.02, 0.24), 0.075, LAMP, { sides: 12, capped: true, kind: LIT })
    for (const d of [0.12, 0.18, 0.25]) s.hoop(w.point(u, v + 0.02, d), w.out, 0.1, 0.008, STEEL, { segments: 12, sides: 4 })
    for (const [a, b] of [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]]) s.pipe(w.point(u + a, v + 0.02 + b, 0.08), w.point(u + a, v + 0.02 + b, 0.26), 0.008, STEEL, { sides: 4 })
  },
  door(w, s, u, hex = 0x6d7f86, sill = 0.25) {
    const high = 2.05
    w.take(u - 0.7, u + 0.7, 0, sill + high + 0.24)
    for (const [a, b, c, d] of [[-0.56, sill - 0.08, -0.46, sill + high + 0.08], [0.46, sill - 0.08, 0.56, sill + high + 0.08], [-0.56, sill + high, 0.56, sill + high + 0.1], [-0.56, sill - 0.1, 0.56, sill]]) w.slab(s, u + a, b, u + c, d, 0, 0.11, GREY)
    w.slab(s, u - 0.46, sill, u + 0.46, sill + high, 0, 0.055, hex)
    for (const v of [0.35, 1, 1.7]) {
      w.slab(s, u - 0.53, sill + v - 0.07, u - 0.4, sill + v + 0.07, 0.05, 0.13, STEEL, METAL)
      s.beam(w.point(u + 0.36, sill + v, 0.09), w.point(u + 0.52, sill + v + 0.1, 0.12), 0.03, 0.05, STEEL, { kind: METAL })
    }
    s.wheel(w.point(u, sill + 1.05, 0.16), w.out, 0.17, STEEL)
    s.pipe(w.point(u, sill + 1.05, 0.05), w.point(u, sill + 1.05, 0.17), 0.03, STEEL, { sides: 6 })
    w.slab(s, u - 0.7, sill + high + 0.2, u + 0.7, sill + high + 0.24, 0, 0.42, GREY)
    w.slab(s, u - 0.5, 0, u + 0.5, 0.1, 0, 0.6, GREY, GRATING)
    WALL.lamp(w, s, u + 0.8, sill + high + 0.05)
  },
  louvre(w, s, u, v, wide = 1.8, high = 1.2) {
    w.take(u - wide / 2 - 0.05, u + wide / 2 + 0.05, v - high / 2 - 0.05, v + high / 2 + 0.05)
    w.slab(s, u - wide / 2, v - high / 2, u + wide / 2, v + high / 2, 0, 0.02, BLACK)
    for (const e of [-1, 1]) {
      w.slab(s, u + e * wide / 2 - 0.05, v - high / 2 - 0.05, u + e * wide / 2 + 0.05, v + high / 2 + 0.05, 0, 0.16, GREY)
      w.slab(s, u - wide / 2, v + e * high / 2 - 0.05, u + wide / 2, v + e * high / 2 + 0.05, 0, 0.16, GREY)
    }
    for (let y = v - high / 2 + 0.09; y < v + high / 2 - 0.04; y += 0.11) {
      const [a, b, c, d] = [w.point(u - wide / 2, y, 0.15), w.point(u + wide / 2, y, 0.15), w.point(u + wide / 2, y + 0.09, 0.05), w.point(u - wide / 2, y + 0.09, 0.05)]
      s.face(a, b, c, d, GREY)
    }
  },
  box(w, s, u, v, hex = GREY, size = 0.5) {
    w.take(u - size / 2, u + size / 2, 0, v + size * 0.65)
    w.slab(s, u - size / 2, v - size * 0.65, u + size / 2, v + size * 0.65, 0.03, 0.22, hex)
    w.slab(s, u - size / 2 + 0.03, v - size * 0.65 + 0.03, u + size / 2 - 0.03, v + size * 0.65 - 0.03, 0.22, 0.245, hex)
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.pipe(w.point(u + a * (size / 2 - 0.06), v + b * (size * 0.65 - 0.06), 0.24), w.point(u + a * (size / 2 - 0.06), v + b * (size * 0.65 - 0.06), 0.262), 0.016, STEEL, { sides: 6, capped: true })
    for (let k = 0; k < 3; k++) {
      const x = u + (k - 1) * size * 0.28
      s.pipe(w.point(x, v - size * 0.65, 0.12), w.point(x, v - size * 0.65 - 0.08, 0.12), 0.026, BRASS, { sides: 6 })
      s.run([w.point(x, v - size * 0.65 - 0.08, 0.12), w.point(x, v - size - 0.1, 0.12), w.point(x, 0.1, 0.05)], 0.012, BLACK, { sides: 5 })
    }
  },
  hose(w, s, u) {
    w.take(u - 0.45, u + 0.45, 0, 1.65)
    w.take(u + 0.7, u + 0.95, 0.5, 1.15)
    w.slab(s, u - 0.45, 0.75, u + 0.45, 1.65, 0, 0.32, RED)
    w.slab(s, u - 0.4, 0.8, u + 0.4, 1.6, 0.32, 0.345, 0xb81c12)
    w.slab(s, u + 0.28, 1.12, u + 0.32, 1.3, 0.345, 0.39, STEEL, METAL)
    s.run([w.point(u - 0.25, 0, 0.16), w.point(u - 0.25, 0.76, 0.16)], 0.045, RED)
    s.pipe(w.point(u + 0.8, 0.5, 0.14), w.point(u + 0.8, 1, 0.14), 0.085, RED, { sides: 14, capped: true })
    s.ball(w.point(u + 0.8, 1, 0.14), 0.085, RED, { rows: 6, sides: 12 })
    s.pipe(w.point(u + 0.8, 1.05, 0.14), w.point(u + 0.8, 1.14, 0.14), 0.03, BLACK, { sides: 6 })
    s.run([w.point(u + 0.8, 1.11, 0.14), w.point(u + 0.93, 1.08, 0.18), w.point(u + 0.93, 0.7, 0.18)], 0.014, BLACK, { sides: 5 })
    w.sign('fire', u, 1.9, 0.2)
  },
  duct(w, s, u) {
    const up = w.tall - 0.5
    w.take(u - 0.42, u + 0.42, 0.5, w.tall)
    w.slab(s, u - 0.3, 0.5, u + 0.3, up, 0.1, 0.55, STEEL, LAGGING)
    for (let v = 0.6; v < up; v += 1.15) w.slab(s, u - 0.35, v, u + 0.35, v + 0.06, 0.06, 0.6, STEEL)
    w.slab(s, u - 0.42, up, u + 0.42, up + 0.16, 0.02, 0.68, GREY)
  },
  riser(w, s, u, hex = GREY) {
    w.take(u - 0.2, u + 0.6, 0, w.tall - 0.6)
    w.take(u, u + 1.95, w.tall - 1.2, w.tall - 0.6)
    const pipes = [[0, 0.075, hex], [0.28, 0.05, RED], [0.5, 0.035, BLUE]]
    pipes.forEach(([du, r, paint], k) => {
      s.run([w.point(u + du, 0, 0.2), w.point(u + du, w.tall - 0.7 - k * 0.2, 0.2), w.point(u + du + 1.4, w.tall - 0.7 - k * 0.2, 0.2)], r, paint, { sides: 10 })
      for (let v = 0.5; v < w.tall - 0.8; v += 1.4) w.slab(s, u + du - r - 0.05, v, u + du + r + 0.05, v + 0.05, 0, 0.21, GREY)
    })
    s.valve(w.point(u, 1.25, 0.2), Y, 0.075, hex, RED, w.out)
    s.flange(w.point(u, 2.3, 0.2), Y, 0.075, hex)
  },
  ring(w, s, u) {
    w.take(u - 0.42, u + 0.42, 0.75, 1.65)
    w.slab(s, u - 0.42, 0.75, u + 0.42, 1.65, 0, 0.03, WHITE)
    for (let k = 0; k < 8; k++) s.hoop(w.point(u, 1.2, 0.1), w.out, 0.29, 0.065, k % 2 ? 0xece9e0 : ORANGE, { segments: 5, sides: 10, from: k * Math.PI / 4, sweep: Math.PI / 4, kind: CANVAS })
    s.hoop(w.point(u, 1.2, 0.1), w.out, 0.375, 0.012, 0xded9c8, { segments: 20, sides: 4, kind: CANVAS })
  },
}

function dress(w, seed, { doors = 9, names = [], low = 0, clear = [], banner } = {}) {
  w.take(0, w.long, w.tall - 0.56, w.tall)
  for (const range of clear) w.take(...range, 0, w.tall)
  if (banner) w.sign(...banner)
  w.hangSigns()
  const underBanner = u => banner && Math.abs(u + 0.6 - banner[1]) < w.widthOf(banner[0], banner[3]) / 2 + 1.5
  const services = [[w.tall - 0.3, 0.03, GREY], [w.tall - 0.4, 0.022, BLACK], [w.tall - 0.48, 0.022, STEEL]]
  for (let u = 0.3; u < w.long - 0.3; u += 6) {
    const s = w.near(u + 3), end = Math.min(u + 6, w.long - 0.3)
    for (const [v, r, hex] of services) s.pipe(w.point(u, v, 0.1), w.point(end, v, 0.1), r, hex, { sides: 6 })
    for (let k = u + 0.4; k < end; k += 1.5) w.slab(s, k, w.tall - 0.55, k + 0.04, w.tall - 0.22, 0, 0.15, STEEL)
  }
  let since = doors * 0.6, k = 0
  for (let u = 1.4; u < w.long - 1.2; k++) {
    const s = w.near(u), pick = chance(seed * 7.3 + k * 3.1), step = 1.7 + 0.9 * chance(seed + k * 9.7)
    since += step
    if (clear.some(([from, to]) => u + 1 > from && u - 1 < to)) { u += step; continue }
    if (since > doors && !low) {
      since = 0
      WALL.door(w, s, u, [0x6d7f86, 0x7a2a20, 0x44606e][k % 3])
      w.sign(names.shift() ?? ['smoking', 'noise', 'hats', 'volts', 'exit'][Math.floor(5 * pick)], u - 1.05, 1.75, 0.42)
    } else if (pick < 0.2) WALL.louvre(w, s, u, w.tall * 0.52)
    else if (pick < 0.4) for (const [i, hex] of [GREY, 0xb8bbb4].entries()) WALL.box(w, s, u - 0.3 + 0.62 * i, 1.5 + 0.12 * i, hex, 0.5 - 0.1 * i)
    else if (pick < 0.52) WALL.hose(w, s, u)
    else if (pick < 0.68 && !underBanner(u)) WALL.riser(w, s, u, [GREY, YELLOW, 0x7d8a86][k % 3])
    else if (pick < 0.8 && w.tall > 3 && !underBanner(u)) WALL.duct(w, s, u)
    else if (pick < 0.9) WALL.ring(w, s, u)
    else w.sign(['pressure', 'loads', 'smoking', 'hats'][k % 4], u, 1.8, 0.45)
    if (k % 3 === 1 && !underBanner(u)) WALL.lamp(w, s, u + 0.8, w.tall - 0.9)
    u += step
  }
  w.hangSigns()
}

const PROPS = {
  drums(s, x, z, y = MAIN_DECK, seed = x) {
    s.use(TIMBER)
    for (let k = -2; k <= 2; k++) s.box(x + 0.27 * k, y + 0.15, z, 0.16, 0.025, 1.25, 0x8a6a42)
    for (const k of [-1, 0, 1]) s.box(x, y + 0.08, z + 0.55 * k, 1.25, 0.1, 0.1, 0x7a5c38)
    for (const [i, [dx, dz]] of [[-0.31, -0.31], [0.31, -0.31], [0.31, 0.31], [-0.31, 0.31]].entries()) {
      const hex = [BLUE, 0x9c2a1c, 0x2d3134, 0xb9bdb7][Math.floor(4 * chance(seed + (i > 2)))]
      s.use(PAINT, 0.7).pipe(at(x + dx, y + 0.165, z + dz), at(x + dx, y + 1.045, z + dz), 0.29, hex, { sides: 20, capped: true })
      for (const v of [0.18, 0.46, 0.74, 1.03]) s.hoop(at(x + dx, y + v, z + dz), Y, 0.292, 0.013, hex, { segments: 20, sides: 5 })
      s.pipe(at(x + dx + 0.17, y + 1.04, z + dz), at(x + dx + 0.17, y + 1.065, z + dz), 0.035, STEEL, { sides: 8, capped: true })
    }
  },
  gas(s, x, z, y = MAIN_DECK, seed = x) {
    s.use(PAINT, 0.6)
    for (const dx of [-0.75, 0.75]) for (const dz of [-0.5, 0.5]) s.beam(at(x + dx, y, z + dz), at(x + dx, y + 1.95, z + dz), 0.07, 0.07, YELLOW)
    for (const v of [0.12, 0.8, 1.9]) for (const dz of [-0.5, 0.5]) s.box(x, y + v, z + dz, 1.5, 0.06, 0.05, YELLOW)
    for (const v of [0.12, 0.8, 1.9]) for (const dx of [-0.75, 0.75]) s.box(x + dx, y + v, z, 0.05, 0.06, 1, YELLOW)
    s.box(x, y + 0.12, z, 1.5, 0.04, 1, GREY, GRATING)
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      const p = at(x - 0.56 + 0.28 * i, y + 0.15, z - 0.29 + 0.29 * j), hex = chance(seed) > 0.5 ? 0x7c1510 : 0x3f4a50
      s.pipe(p, at(p.x, y + 1.4, p.z), 0.115, hex, { sides: 14 })
      s.ball(at(p.x, y + 1.4, p.z), 0.115, 0xd8d8d0, { rows: 6, sides: 14 })
      s.pipe(at(p.x, y + 1.48, p.z), at(p.x, y + 1.62, p.z), 0.03, BRASS, { sides: 6, kind: METAL })
      s.wheel(at(p.x, y + 1.62, p.z), Y, 0.04, DARK)
    }
  },
  tote(s, x, z, y = MAIN_DECK) {
    s.use(CANVAS, 0.1).block([x - 0.5, y + 0.2, z - 0.42], [x + 0.5, y + 1.15, z + 0.42], 0xd9dcd4)
    s.use(METAL)
    for (let v = 0.2; v <= 1.16; v += 0.19) s.run([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => at(x + 0.53 * a, y + v, z + 0.45 * b)), 0.012, STEEL, { sides: 5, bend: 0.08 })
    for (let u = -0.45; u <= 0.46; u += 0.18) for (const b of [-1, 1]) s.pipe(at(x + u, y + 0.15, z + 0.45 * b), at(x + u, y + 1.17, z + 0.45 * b), 0.011, STEEL, { sides: 5 })
    for (let u = -0.36; u <= 0.37; u += 0.18) for (const a of [-1, 1]) s.pipe(at(x + 0.53 * a, y + 0.15, z + u), at(x + 0.53 * a, y + 1.17, z + u), 0.011, STEEL, { sides: 5 })
    s.use(PAINT).box(x, y + 0.08, z, 1.1, 0.12, 0.95, DARK)
    s.pipe(at(x, y + 1.15, z), at(x, y + 1.2, z), 0.12, RED, { sides: 14, capped: true })
  },
  reel(s, x, z, y = MAIN_DECK, hex = YELLOW) {
    const c = at(x, y + 1.05, z)
    s.use(PAINT, 0.7)
    for (const d of [-0.62, 0.62]) {
      s.hoop(at(x, c.y, z + d), Z, 0.95, 0.04, hex, { segments: 28, sides: 6 })
      s.hoop(at(x, c.y, z + d), Z, 0.42, 0.03, hex, { segments: 18, sides: 6 })
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; s.beam(at(x + 0.1 * Math.cos(a), c.y + 0.1 * Math.sin(a), z + d), at(x + 0.94 * Math.cos(a), c.y + 0.94 * Math.sin(a), z + d), 0.05, 0.05, hex) }
      for (const e of [-1, 1]) s.beam(at(x + 0.8 * e, y, z + d * 1.2), at(x, c.y, z + d * 1.2), 0.09, 0.09, hex)
    }
    s.use(RUBBER)
    for (let k = 0; k < 13; k++) s.hoop(at(x, c.y, z - 0.54 + 0.09 * k), Z, 0.68 + 0.05 * (k % 2), 0.05, BLACK, { segments: 26, sides: 6 })
    s.pipe(at(x, c.y, z - 0.6), at(x, c.y, z + 0.6), 0.66, BLACK, { sides: 24 })
  },
  basket(s, x, z, y = MAIN_DECK, seed = x) {
    const hex = [YELLOW, BLUE, ORANGE][Math.floor(3 * chance(seed))], long = 6.4
    s.use(PAINT, 0.75).box(x, y + 0.15, z, long, 0.06, 1.3, hex, GRATING)
    for (const v of [0.12, 0.6, 1.05]) for (const e of [-1, 1]) {
      s.box(x, y + v, z + 0.65 * e, long, 0.07, 0.07, hex)
      s.box(x + e * long / 2, y + v, z, 0.07, 0.07, 1.3, hex)
    }
    for (let k = 0; k <= 5; k++) for (const e of [-1, 1]) s.beam(at(x - long / 2 + k * long / 5, y, z + 0.65 * e), at(x - long / 2 + k * long / 5, y + 1.08, z + 0.65 * e), 0.08, 0.08, hex)
    for (let k = 0; k < 6; k++) s.pipe(at(x - 2.7 - 0.2 * chance(k + seed), y + 0.3 + 0.2 * (k > 3), z - 0.42 + 0.27 * (k % 4) + 0.1 * (k > 3)), at(x + 2.6 + 0.4 * chance(k * 3 + seed), y + 0.3 + 0.2 * (k > 3), z - 0.42 + 0.27 * (k % 4) + 0.1 * (k > 3)), 0.09 + 0.02 * (k % 2), [0x5b4335, 0x3c4246, 0x7d5a30][k % 3], { sides: 12, capped: true, kind: PIPE })
    s.use(METAL)
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.slack(at(x + a * long * 0.45, y + 1.08, z + 0.65 * b), at(x + a * 0.8, y + 1.12, z + 0.2 * b), 0.12, 0.014, STEEL)
  },
  tarp(s, x, z, y = MAIN_DECK, seed = x) {
    const hex = [0x2b5a3c, 0x2c4e78, 0x6d6a5e][Math.floor(3 * chance(seed))], n = 10, long = 2.2, wide = 1.5, spot = (i, j) => {
      const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.max(Math.abs(u), Math.abs(v)), sag = 0.06 * Math.sin(u * 7 + seed) * Math.sin(v * 5)
      return at(x + long / 2 * (r > 0.8 ? u * 1.08 : u), y + (r > 0.8 ? 1.25 * (1 - (r - 0.8) / 0.2) + 0.05 : 1.25 + 0.1 * (1 - r) + sag), z + wide / 2 * (r > 0.8 ? v * 1.08 : v))
    }
    s.use(CANVAS)
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s.face(spot(i, j + 1), spot(i + 1, j + 1), spot(i + 1, j), spot(i, j), hex)
    for (const u of [-0.5, 0.5]) s.run([at(x + u, y, z - wide / 2 - 0.09), at(x + u, y + 1.36, z - wide / 2 + 0.1), at(x + u, y + 1.36, z + wide / 2 - 0.1), at(x + u, y, z + wide / 2 + 0.09)], 0.016, 0xc8b98a, { sides: 5, bend: 0.1 })
  },
  hatch(s, x, z, y = MAIN_DECK) {
    s.use(HAZARD).box(x, y + 0.08, z, 2.3, 0.05, 2.3, YELLOW)
    s.use(PAINT, 0.6).box(x, y + 0.24, z, 1.8, 0.4, 1.8, GREY)
    s.box(x, y + 0.48, z, 1.94, 0.08, 1.94, 0x6d7f86, DECK)
    s.wheel(at(x, y + 0.62, z), Y, 0.24, STEEL)
    for (const a of [-1, 1]) for (const b of [-0.6, 0, 0.6]) {
      s.beam(at(x + a * 0.92, y + 0.36, z + b), at(x + a * 1.02, y + 0.54, z + b), 0.08, 0.05, STEEL, { capped: true })
      s.beam(at(x + b, y + 0.36, z + a * 0.92), at(x + b, y + 0.54, z + a * 1.02), 0.08, 0.05, STEEL, { capped: true })
    }
  },
  gooseneck(s, x, z, y = MAIN_DECK, hex = GREY) {
    s.use(PAINT, 0.6).run([at(x, y, z), at(x, y + 1.5, z), at(x + 0.42, y + 1.5, z), at(x + 0.42, y + 1.05, z)], 0.13, hex, { sides: 14, bend: 0.22 })
    s.flange(at(x, y + 0.5, z), Y, 0.13, hex)
    s.pipe(at(x + 0.42, y + 1.06, z), at(x + 0.42, y + 0.98, z), 0.19, hex, { sides: 14, capped: true })
  },
  bollard(s, x, z, y = MAIN_DECK) {
    s.use(PAINT, 0.9).box(x, y + 0.07, z, 1.7, 0.1, 0.7, YELLOW)
    for (const e of [-0.5, 0.5]) {
      s.pipe(at(x + e, y + 0.1, z), at(x + e, y + 0.75, z), 0.18, YELLOW, { sides: 18 })
      s.pipe(at(x + e, y + 0.75, z), at(x + e, y + 0.85, z), 0.25, YELLOW, { sides: 18, capped: true })
    }
  },
  mushroom(s, x, z, y) {
    s.use(PAINT, 0.4).pipe(at(x, y, z), at(x, y + 0.7, z), 0.28, WHITE, { sides: 16 })
    s.pipe(at(x, y + 0.7, z), at(x, y + 0.95, z), 0.55, WHITE, { sides: 20, end: 0.2, capped: true })
  },
  cooler(s, x, z, y) {
    s.use(PAINT, 0.35).block([x - 1.1, y + 0.15, z - 0.8], [x + 1.1, y + 1.5, z + 0.8], 0xc6cac7)
    for (const e of [-1, 1]) s.box(x + 0.95 * e, y + 0.08, z, 0.12, 0.16, 1.6, DARK)
    for (const e of [-0.52, 0.52]) {
      s.pipe(at(x + e, y + 1.5, z), at(x + e, y + 1.68, z), 0.46, 0xc6cac7, { sides: 22 })
      s.pipe(at(x + e, y + 1.5, z), at(x + e, y + 1.52, z), 0.45, BLACK, { sides: 22, capped: true })
      for (let k = 0; k < 5; k++) { const a = k * 1.257; s.beam(at(x + e + 0.08 * Math.cos(a), y + 1.6, z + 0.08 * Math.sin(a)), at(x + e + 0.42 * Math.cos(a), y + 1.6, z + 0.42 * Math.sin(a)), 0.14, 0.015, DARK) }
      for (const r of [0.14, 0.24, 0.34, 0.45]) s.hoop(at(x + e, y + 1.69, z), Y, r, 0.008, STEEL, { segments: 18, sides: 4 })
    }
    for (let k = 0; k < 16; k++) for (const e of [-1, 1]) s.box(x - 0.98 + 0.13 * k, y + 0.8, z + 0.805 * e, 0.05, 1.1, 0.02, DARK)
  },
  pump(s, x, z, y = MAIN_DECK, hex = BLUE) {
    s.use(PAINT, 0.6).box(x, y + 0.12, z, 2.6, 0.2, 1, GREY)
    s.pipe(at(x - 1.05, y + 0.72, z), at(x + 0.1, y + 0.72, z), 0.4, hex, { sides: 20, capped: true })
    for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7; s.beam(at(x - 1, y + 0.72 + 0.41 * Math.sin(a), z + 0.41 * Math.cos(a)), at(x, y + 0.72 + 0.41 * Math.sin(a), z + 0.41 * Math.cos(a)), 0.03, 0.06, hex) }
    s.pipe(at(x + 0.1, y + 0.72, z), at(x + 0.5, y + 0.72, z), 0.1, STEEL, { sides: 10, kind: METAL })
    s.pipe(at(x + 0.5, y + 0.72, z), at(x + 0.95, y + 0.72, z), 0.48, hex, { sides: 20, capped: true })
    s.run([at(x + 0.8, y + 1.1, z), at(x + 0.8, y + 2.1, z), at(x + 0.8, y + 2.1, z + 1.3), at(x + 0.8, y, z + 1.3)], 0.13, GREY, { sides: 12 })
    s.valve(at(x + 0.8, y + 1.1, z + 1.3), Y, 0.13, hex, RED, X)
    s.flange(at(x + 0.8, y + 1.75, z), Y, 0.13, GREY)
  },
}

function manifold(s, x, z, long, pipes = 5) {
  const y = MAIN_DECK
  s.use(PAINT, 0.6)
  for (let k = 0; k < pipes; k++) {
    const r = [0.16, 0.12, 0.2, 0.1, 0.14][k % 5], hex = [GREY, YELLOW, 0x7d8a86, RED, BLUE][k % 5], zz = z + 0.72 * k
    s.run([at(x, y, zz), at(x, y + 0.9, zz), at(x + long, y + 0.9, zz), at(x + long, y, zz)], r, hex, { sides: 12 })
    s.valve(at(x + long * (0.3 + 0.12 * (k % 3)), y + 0.9, zz), X, r, hex, k % 2 ? RED : BLUE)
    for (const f of [0.12, 0.7, 0.88]) s.flange(at(x + long * f, y + 0.9, zz), X, r, hex)
    if (k) s.pipe(at(x + long * 0.8, y + 0.9, zz), at(x + long * 0.8, y + 0.9, zz - 0.72), r * 0.7, hex, { sides: 10 })
    s.pipe(at(x + long * 0.6, y + 0.9 + r, zz), at(x + long * 0.6, y + 1.35, zz), 0.02, STEEL, { sides: 6 })
    s.pipe(at(x + long * 0.6 - 0.03, y + 1.42, zz), at(x + long * 0.6 + 0.03, y + 1.42, zz), 0.09, 0xe6e6de, { sides: 14, capped: true })
  }
  for (const f of [0.2, 0.8]) for (const v of [0.68]) s.box(x + long * f, y + v, z + 0.36 * (pipes - 1), 0.12, 0.12, 0.72 * pipes, GREY)
  for (const f of [0.2, 0.8]) for (let k = 0; k <= pipes; k += pipes) s.beam(at(x + long * f, y, z + 0.72 * k - 0.36), at(x + long * f, y + 0.7, z + 0.72 * k - 0.36), 0.12, 0.12, GREY)
}

export function floodlight(s, p, aim, hex = DARK) {
  const to = p.clone().add(aim.clone().setLength(0.22))
  s.use(PAINT, 0.4).pipe(p, to, 0.13, hex, { sides: 14, end: 0.27, capped: true })
  s.pipe(to, to.clone().add(aim.clone().setLength(0.015)), 0.24, LAMP, { sides: 16, capped: true, kind: LIT })
  s.hoop(p.clone().lerp(to, 0.5), at(aim.z, 0, -aim.x).normalize(), 0.3, 0.018, STEEL, { segments: 10, sides: 5, sweep: Math.PI })
}

function legs(fine, signs) {
  LEGS.forEach(({ x, z, radius }, n) => {
    const out = Math.sign(z), s = fine.near(x, 6, z + out * radius)
    s.use(PAINT, 0.8)
    const spot = (a, r, y) => at(x + r * Math.cos(a), y, z + r * Math.sin(a)), facing = a => at(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(-1)
    for (const y of [5.5, 9.5]) s.bolts(at(x, y + 0.2, z), Y, radius + 0.08, 0.05, 48, STEEL)
    for (const [k, a] of [0.5, 1.75, 2.75].entries()) {
      s.pipe(spot(out * a, radius + 0.24, -7), spot(out * a, radius + 0.24, UNDERSIDE - 2.3), [0.14, 0.09, 0.2][k], [GREY, RED, YELLOW][k], { sides: 12 })
      for (let y = -4; y < UNDERSIDE - 2.5; y += 2.2) s.beam(spot(out * a, radius - 0.05, y), spot(out * a, radius + 0.42, y), 0.5, 0.08, YELLOW, { capped: true })
      s.flange(spot(out * a, radius + 0.24, 4.4), Y, [0.14, 0.09, 0.2][k], GREY)
    }
    for (let k = 0; k < 6; k++) s.beam(spot(0.4 + k * 1.05, radius + 0.16, -5.5), spot(0.4 + k * 1.05, radius + 0.16, -3.2), 0.24, 0.22, 0xb5b8b2, { capped: true, kind: METAL })
    for (let a = 0; a < 24; a++) { const b = a * Math.PI / 12; s.face(spot(b, radius, UNDERSIDE - 2.6), spot(b, radius + 0.5, UNDERSIDE - 2.05), spot(b, radius + 1.5, UNDERSIDE), spot(b, radius, UNDERSIDE), YELLOW) }
    const plateAt = (id, a, y, tall) => signs.put(id, spot(a, radius + 0.07, y), facing(a), Y, tall)
    plateAt(`leg${n + 1}`, out * Math.PI / 2, 8, 2)
    for (let metre = 16; metre <= 28; metre++) for (const turn of [0.9, 2.24]) plateAt(`draught${metre}`, out * turn + 0.62 / radius, metre - DRAUGHT, 0.4)
    if (radius < 5) return
    for (let k = -2; k <= 2; k++) {
      const p = at(x + 0.95 * k, 1.9 + 0.2 * (k % 2), z + out * (radius + 0.55))
      for (const [r, t] of [[0.4, 0.16], [0.28, 0.12]]) s.use(RUBBER).hoop(p, Z, r, t, BLACK, { segments: 20, sides: 10 })
      s.use(METAL).slack(at(p.x, 3.4, p.z), at(p.x, p.y + 0.4, p.z), 0, 0.03, STEEL)
    }
    for (const { angle: a, wheel } of mooringLines({ x, z, radius })) {
      const t = fine.near(x, MAIN_DECK, z).use(PAINT, 0.7), axis = at(-Math.sin(a), 0, Math.cos(a)), hub = spot(a, wheel, WHEEL_HIGH), along = d => hub.clone().addScaledVector(axis, d)
      t.pipe(along(-0.3), along(0.3), WHEEL - 0.14, 0x5c5046, { sides: 24, capped: true, kind: METAL })
      for (const e of [-0.36, 0.36]) {
        t.pipe(along(e - 0.05), along(e + 0.05), WHEEL + 0.16, YELLOW, { sides: 32, capped: true })
        t.bolts(along(e + Math.sign(e) * 0.05), axis.clone().multiplyScalar(Math.sign(e)), 0.6, 0.05, 10, STEEL)
        for (const r of [-1.7, -0.9]) t.beam(spot(a, wheel + r, MAIN_DECK).addScaledVector(axis, e * 1.5), along(e * 1.5), 0.16, 0.32, YELLOW, { capped: true })
      }
      t.pipe(along(-0.72), along(0.72), 0.14, STEEL, { sides: 14, capped: true, kind: METAL })
      t.pipe(spot(a, wheel - 2.3, MAIN_DECK + 1.6), spot(a, wheel - 2.3, MAIN_DECK + 2.7), 0.42, GREY, { sides: 20, capped: true })
      t.handrail([spot(a - 0.16, wheel - 3.7, MAIN_DECK + 0.05), spot(a + 0.16, wheel - 3.7, MAIN_DECK + 0.05)])
    }
  })
}

function underdeck(fine) {
  for (let x = -40; x <= 40; x += 8) for (const z of [-26, -17, -6, 6, 17, 26]) {
    const s = fine.near(x, UNDERSIDE, z).use(PAINT, 0.7), y = UNDERSIDE - 0.55
    const row = Math.round(z / 9)
    for (const [k, [r, hex]] of [[0.17, GREY], [0.1, RED], [0.13, 0x7d8a86], [0.08, BLUE]].entries()) {
      s.pipe(at(x - 4, y - 0.1 * (k % 2), z + 0.45 * k), at(x + 4, y - 0.1 * (k % 2), z + 0.45 * k), r, hex, { sides: 10 })
      if ((k + row + x / 8) % 3 === 0) s.valve(at(x + 1, y - 0.1 * (k % 2), z + 0.45 * k), X, r, hex, RED, at(0, -1, 0))
      else s.flange(at(x - 2 + k, y - 0.1 * (k % 2), z + 0.45 * k), X, r, hex)
    }
    for (const dx of [-3, 0, 3]) {
      s.box(x + dx, y - 0.32, z + 0.7, 0.08, 0.06, 2, STEEL)
      for (const dz of [-0.28, 1.68]) s.pipe(at(x + dx, y - 0.32, z + dz), at(x + dx, UNDERSIDE + 0.3, z + dz), 0.018, STEEL, { sides: 5 })
    }
    s.use(METAL).box(x, y + 0.12, z - 1.1, 8, 0.03, 0.55, STEEL, GRATING)
    for (let k = 0; k < 6; k++) s.pipe(at(x - 4, y + 0.16, z - 1.3 + 0.08 * k), at(x + 4, y + 0.16, z - 1.3 + 0.08 * k), 0.026, k % 3 ? BLACK : 0x4a5a66, { sides: 5, kind: RUBBER })
    if ((x / 8 + row) % 2 === 0) floodlight(s, at(x + 2, UNDERSIDE - 0.4, z + 3), at(0, -1, 0.1))
  }
  for (const [x, z, r] of [[21, 24.4, 0.35], [20, 25.6, 0.25], [-24, 24, 0.4], [-25.2, -24.6, 0.3], [6, -25, 0.3], [-4.5, 24.5, 0.28]]) {
    const s = fine.near(x, 6, z).use(PAINT, 0.85)
    s.pipe(at(x, -9, z), at(x, UNDERSIDE + 0.8, z), r, YELLOW, { sides: 18 })
    for (const y of [2.4, 7.5]) s.flange(at(x, y, z), Y, r, YELLOW)
  }
  const s = fine.near(0, UNDERSIDE, 0).use(PAINT, 0.7)
  for (const z of [-7, 7]) s.girder(at(-10, UNDERSIDE - 0.7, z), at(10, UNDERSIDE - 0.7, z), 0.4, 0.9, YELLOW)
  s.girder(at(-1, UNDERSIDE - 1.3, -7), at(-1, UNDERSIDE - 1.3, 7), 0.5, 0.8, YELLOW)
  s.pipe(at(-1, 1.2, 0), at(-1, 7.2, 0), 1.02, 0x3a4448, { sides: 28, capped: true })
  for (const y of [1.6, 3, 4.4, 5.8, 7]) { s.pipe(at(-1, y - 0.14, 0), at(-1, y + 0.14, 0), 1.35, YELLOW, { sides: 28, capped: true }); s.bolts(at(-1, y + 0.14, 0), Y, 1.18, 0.06, 20, STEEL) }
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3, top = at(-1 + 4.4 * Math.cos(a), UNDERSIDE - 0.3, 4.4 * Math.sin(a)), foot = at(-1 + 1.4 * Math.cos(a), 6.9, 1.4 * Math.sin(a)), mid = top.clone().lerp(foot, 0.45)
    s.pipe(top, mid, 0.24, 0x44606e, { sides: 14, capped: true })
    s.pipe(mid, foot, 0.11, STEEL, { sides: 10, kind: METAL })
  }
}

function deckEdge(fine, signs) {
  for (const side of [-1, 1]) {
    const w = wall(fine, signs, at(-side * HALF_LONG, UNDERSIDE + 1.6, side * (HALF_WIDE + 0.12)), at(side, 0, 0), 2 * HALF_LONG, 3.9)
    dress(w, side + 4, { low: 1, clear: [[50 - NAME_REACH, 50 + NAME_REACH], ...edgePanels(side).map(({ x, isDoorway }) => { const u = HALF_LONG + side * x, half = isDoorway ? 1.7 : 1.35; return [u - half, u + half] })] })
    signs.put('name', at(side > 0 ? 6 : -6, UNDERSIDE + 3.5, side * (HALF_WIDE + 0.2)), at(side, 0, 0), Y, 2.7)
    for (let x = -42; x <= 42; x += 3) {
      const s = fine.near(x, MAIN_DECK, side * 37).use(PAINT, 0.6)
      s.beam(at(x, MAIN_DECK - 1.35, side * HALF_WIDE), at(x, MAIN_DECK - 0.05, side * (HALF_WIDE + 1.3)), 0.08, 0.14, GREY)
      if (x % 2) continue
      s.pipe(at(x + 0.8, MAIN_DECK - 1.55, side * (HALF_WIDE + 0.02)), at(x + 0.8, MAIN_DECK - 1.75, side * (HALF_WIDE + 0.42)), 0.12, GREY, { sides: 12 })
    }
  }
  for (const end of [-1, 1]) dress(wall(fine, signs, at(end * (HALF_LONG + 0.12), UNDERSIDE + 1.6, end * HALF_WIDE), at(0, 0, -end), 2 * HALF_WIDE, 3.9), end + 9, { low: 1 })
  for (const [x, z] of [[-40, 33], [40, 33], [-40, -33], [40, -33]]) {
    const t = fine.near(x, MAIN_DECK, z)
    const betweenBoats = x > 0 && z > 0
    PROPS.bollard(t, betweenBoats ? 32.5 : x - 4 * Math.sign(x), z + 2.4 * Math.sign(z))
    PROPS.gooseneck(t, betweenBoats ? 30 : x - 7 * Math.sign(x), z + 2.6 * Math.sign(z))
  }
}

const MODULES = [[12, -26, 18, 12, 6, ['cement', 'smoking']], [14, 26, 14, 12, 5, ['mud', 'noise']], [-28, 27, 22, 11, 7, ['engine', 'noise', 'volts']], [-30, -26, 16, 11, 5.4, ['shaker', 'hats']], [-41, 0, 5, 16, 4, ['volts']]]
function modules(fine, signs) {
  MODULES.forEach(([x, z, long, wide, tall, names], n) => {
    const left = x - long / 2 - 0.06, right = x + long / 2 + 0.06, back = z - wide / 2 - 0.06, front = z + wide / 2 + 0.06, y = MAIN_DECK
    const sides = [[at(left, y, front), X, long], [at(right, y, back), X.clone().negate(), long], [at(right, y, front), Z.clone().negate(), wide], [at(left, y, back), Z, wide]]
    sides.forEach(([origin, along, reach], k) => {
      const w = wall(fine, signs, origin, along, reach, tall)
      if (!k) w.take(0.2, 1, 0, tall)
      dress(w, n * 11 + k * 3, { names: k ? [] : names.slice(1), banner: reach > 10 && [names[0].length > 4 && !['volts'].includes(names[0]) ? names[0] : 'keep', reach * 0.72, tall - 0.95, 0.5, 0.04] })
      const s = w.near(1)
      if (!k) s.ladder(w.point(0.6, 0, 0.25), w.point(0.6, tall + 1, 0.25), w.out)
      for (const e of [0.35, reach - 0.35]) floodlight(w.near(e), w.point(e, tall + 0.3, 0.2), w.out.clone().add(at(0, -0.8, 0)))
    })
    const roof = y + tall + 0.05, clear = n === 0 || n === 2
    if (clear) return
    for (let k = 0; k < 4; k++) {
      const u = x - long / 2 + 2 + (long - 4) * k / 3, s = fine.near(u, roof, z)
      if (long < 6) { PROPS.cooler(s, x, z - 5 + 3.4 * k, roof); continue }
      k % 2 ? PROPS.cooler(s, u, z + 2, roof) : PROPS.mushroom(s, u, z - 2.6, roof)
      PROPS.gooseneck(s, u + 1.1, z - 0.6, roof)
    }
    if (long < 6) return
    const s = fine.near(x, roof, z)
    s.use(LAGGING).run([at(x - long / 2 + 1, roof, z + 4), at(x - long / 2 + 1, roof + 0.8, z + 4), at(x + long / 2 - 1, roof + 0.8, z + 4), at(x + long / 2 - 1, roof, z + 4)], 0.3, STEEL, { sides: 16 })
    for (let k = 0; k < 4; k++) s.use(PAINT).box(x - long / 2 + 2.5 + k * (long - 5) / 3, roof + 0.25, z + 4, 0.12, 0.5, 0.7, GREY)
  })
  const s = fine.near(-28, MAIN_DECK + 8, 27)
  for (let i = 0; i < 6; i++) {
    const x = -36 + 3.1 * i, y = MAIN_DECK
    s.use(PAINT, 0.6).box(x, y + 7.15, 27, 1.9, 0.2, 1.9, GREY)
    s.flange(at(x, y + 8, 27), Y, 0.55, GREY)
    for (const v of [9.1, 10.3, 11.4, 12.4]) s.hoop(at(x, y + v, 27), Y, 0.87, 0.025, STEEL, { segments: 24, sides: 5 })
    for (const a of [0.8, 2.9, 5]) s.use(METAL).pipe(at(x + 0.6 * Math.cos(a), y + 14, 27 + 0.6 * Math.sin(a)), at(x + 1.5 * Math.cos(a), y + 7.1, 27 + 2.6 * Math.sin(a)), 0.012, STEEL, { sides: 4 })
  }
  for (let i = 0; i < 5; i++) for (const row of [0, 1]) {
    const x = 5 + 3.6 * i, z = -28.4 + 4.6 * row, y = MAIN_DECK + 6, t = fine.near(x, y, z).use(PAINT, 0.35)
    t.pipe(at(x, y + 6.55, z), at(x, y + 6.85, z), 0.34, WHITE, { sides: 18, capped: true })
    t.bolts(at(x, y + 6.85, z), Y, 0.28, 0.03, 12, STEEL)
    t.hoop(at(x, y + 1.05, z), Y, 1.47, 0.035, WHITE, { segments: 32, sides: 6 })
    t.hoop(at(x, y + 5.9, z), Y, 1.47, 0.035, WHITE, { segments: 32, sides: 6 })
    t.valve(at(x, y - 0.15, z + 0.9), Z, 0.13, YELLOW, RED)
    t.run([at(x, y + 0.2, z), at(x, y - 0.15, z + 0.3), at(x, y - 0.15, z + 2.1)], 0.13, YELLOW, { sides: 12 })
    t.run([at(x + 0.5, y + 6.5, z), at(x + 0.5, y + 7.15, z), at(x + 1.75, y + 7.15, z), at(x + 1.75, y, z)], 0.075, GREY, { sides: 10 })
    t.flange(at(x + 1.75, y + 3.2, z), Y, 0.075, GREY)
    t.ladder(at(x - 1.6, y, z), at(x - 1.6, y + 6.6, z), at(-1, 0, 0))
  }
  const y = MAIN_DECK + 12.7
  for (const z of [-26.1]) {
    const t = fine.near(12, y, z)
    t.use(PAINT, 0.6).box(12.2, y, z, 17.5, 0.05, 1.1, GREY, GRATING)
    t.handrail([at(3.5, y, z - 0.55), at(21, y, z - 0.55), at(21, y, z + 0.55), at(3.5, y, z + 0.55)], undefined, true)
  }
}

function containers(fine, signs) {
  CONTAINERS.forEach(({ x, z, long, hex }, n) => {
    const s = fine.near(x, MAIN_DECK, z).use(PAINT, 0.7), end = x + long / 2 + 0.03, y = MAIN_DECK
    for (const e of [-1, 1]) for (const v of [0.18, 2.52]) for (const side of [-1, 1]) s.box(x + e * long / 2, y + v, z + side * 1.2, 0.2, 0.2, 0.2, hex)
    for (const d of [-0.56, 0.56]) {
      s.box(end + 0.02, y + 1.36, z + d, 0.05, 2.2, 1.06, hex)
      for (const k of [-0.26, 0.26]) {
        s.pipe(at(end + 0.08, y + 0.2, z + d + k), at(end + 0.08, y + 2.5, z + d + k), 0.022, STEEL, { sides: 7, kind: METAL })
        s.beam(at(end + 0.1, y + 1.1, z + d + k), at(end + 0.1, y + 1.06, z + d + k * 0.1), 0.02, 0.045, STEEL, { kind: METAL })
        for (const v of [0.4, 1.1, 1.8, 2.35]) s.box(end + 0.07, y + v, z + d + k, 0.05, 0.08, 0.1, STEEL)
      }
    }
    signs.put('tare', at(end + 0.06, y + 1.95, z - 0.56), at(0, 0, -1), Y, 0.36)
    if (long > 4) for (const side of [-1, 1]) signs.put(n % 2 ? 'keep' : 'cargo', at(x, y + 1.45, z + side * 1.3), at(side, 0, 0), Y, n % 2 ? 0.55 : 1.2)
    s.use(METAL)
    for (const a of [-1, 1]) for (const b of [-1, 1]) s.slack(at(x + a * long * 0.48, y + 2.66, z + 1.15 * b), at(x + a * 0.35, y + 2.68, z + 0.15 * b), 0.02, 0.014, STEEL)
    s.hoop(at(x, y + 2.7, z), Y, 0.16, 0.022, STEEL, { segments: 14 })
  })
}

function deckGear(fine, signs) {
  const list = [
    ['drums', -8, 22.5], ['drums', -6.2, 22.4], ['gas', -3.6, 22.6], ['tote', -1.2, 22.4], ['tote', 0.2, 22.5], ['reel', -13, 24], ['basket', -9.8, 27.4], ['basket', -9.6, 29.3], ['tarp', -3.8, 26], ['tarp', -4, 28.4], ['hatch', -13.6, 32.6], ['gas', 5.2, 24], ['reel', 5, 27.6], ['drums', 5.4, 34.4], ['pump', -8, 33.2],
    ['drums', -19.5, -22], ['tote', -17.6, -22.2], ['tote', -17.5, -24], ['reel', -13.6, -23], ['basket', -13.5, -27.4], ['tarp', -4, -23], ['tarp', -1.4, -23.2], ['gas', 0.8, -24.4], ['hatch', -1.5, -28.6], ['pump', -4.6, -31.6], ['basket', -16.8, -33.6], ['drums', 1.2, -33], ['reel', 0.8, -30.2],
    ['pump', 23.3, 22.4], ['gas', 23.4, -21], ['tote', 23.4, 8], ['drums', 23.2, -6], ['hatch', 17, 9], ['pump', 16, -9.5], ['reel', 17.6, -5], ['tarp', 16.4, 3.4], ['gas', 14.6, 6.4], ['drums', 14.4, -3], ['pump', -37, 9.8], ['drums', -37, -10], ['gas', -37, -12.4], ['hatch', 28, 31], ['hatch', 28, -31], ['tarp', 35, 30.4], ['basket', 23.4, 33.8], ['basket', 33, -33.6],
  ]
  for (const [kind, x, z] of list) PROPS[kind](fine.near(x, MAIN_DECK, z), x, z)
  manifold(fine.near(-12, MAIN_DECK, 24), -4.2, 30, 6.4)
  manifold(fine.near(-8, MAIN_DECK, -30), -13.6, -32, 6.5, 4)
  manifold(fine.near(16, MAIN_DECK, 12), 13.4, -15.2, 6.6, 5)
  const y = MAIN_DECK + 0.062, line = (x0, z0, x1, z1) => {
    const s = fine.near((x0 + x1) / 2, MAIN_DECK, (z0 + z1) / 2).use(DECK)
    s.block([Math.min(x0, x1) - 0.06, y, Math.min(z0, z1) - 0.06], [Math.max(x0, x1) + 0.06, y + 0.006, Math.max(z0, z1) + 0.06], 0xc79a16)
  }
  for (const z of [19.4, 21, -19.4, -21]) for (let x = -38; x < 24; x += 10) line(x, z, Math.min(x + 10, 24), z)
  for (const x of [23.9, 22.4]) for (let z = -34; z < 34; z += 8.5) line(x, z, x, z + 8.5)
  for (const [x, z] of [[-6, 20.2], [12, -20.2], [-26, 20.2]]) signs.put('keep', at(x, y + 0.02, z), X, at(0, 0, -1), 0.8)
  for (let x = -40; x <= 24; x += 8) for (const z of [-35, 35, -20.2, 20.2]) {
    const s = fine.near(x, MAIN_DECK, z)
    s.use(PAINT).box(x + 2, y + 0.01, z, 0.7, 0.02, 0.4, DARK, GRATING)
    s.use(METAL).hoop(at(x + 4, y + 0.02, z), Z, 0.09, 0.018, STEEL, { segments: 10, sides: 5, sweep: Math.PI })
  }
  for (const [z, r, hex, up] of [[13.6, 0.3, 0x7e2219, 1.2], [14.4, 0.2, GREY, 1.2], [14.95, 0.2, BLUE, 1.2], [-14, 0.36, GREY, 1.4], [-14.9, 0.2, YELLOW, 1.2], [-15.4, 0.14, GREEN, 1.2]]) for (let x = -35; x < 21; x += 6) {
    const s = fine.near(x, MAIN_DECK, z).use(PAINT, 0.6)
    s.flange(at(x + 1.5, MAIN_DECK + up, z), X, r, hex)
    s.hoop(at(x - 1, MAIN_DECK + up, z), X, r + 0.015, 0.02, STEEL, { segments: 14, sides: 5 })
    if (chance(x + z) > 0.72) s.valve(at(x + 3.4, MAIN_DECK + up, z), X, r, hex)
  }
}

function mastLadder(s) {
  const low = 4.1, tall = 14.9, halfWide = v => 0.65 - 0.4 * (v - low) / tall, spot = (v, z, off = 0.17) => at(37 + halfWide(v) + off, ROOF + v, z), top = 18.2
  s.use(PAINT, 0.4)
  for (const z of [-0.2, 0.2]) s.beam(spot(low, z), spot(top, z), 0.025, 0.06, GREY, { capped: true })
  for (let v = low + 0.3; v < top; v += 0.3) s.pipe(spot(v, -0.2), spot(v, 0.2), 0.016, GREY, { sides: 6 })
  for (let k = 1; k < 12; k++) {
    const v = low + tall * k / 12
    for (const e of [-1, 1]) s.beam(spot(v, 0.2 * e), spot(v, halfWide(v) * e, 0), 0.035, 0.035, GREY)
  }
}

function quarters(fine, signs) {
  const from = 25, to = 42, half = 25
  for (let floor = 0; floor < 4; floor++) {
    const y = MAIN_DECK + 3.3 * floor
    for (let z = -23; z <= 23; z += 2.3) for (const [x, way] of [[to, 1], [from, -1]]) {
      const s = fine.near(x, y, z).use(PAINT, 0.25), d = x + 0.09 * way
      for (const e of [-1, 1]) s.box(d, y + 1.9, z + 0.62 * e, 0.12, 1.24, 0.07, 0xb9bdba)
      for (const e of [-1, 1]) s.box(d, y + 1.9 + 0.58 * e, z, 0.12, 0.07, 1.3, 0xb9bdba)
      s.box(x + 0.15 * way, y + 2.58, z, 0.3, 0.04, 1.42, GREY)
      s.box(x + 0.1 * way, y + 1.27, z, 0.2, 0.05, 1.34, GREY)
      if (chance(z * 3 + floor) > 0.86) {
        s.box(x + 0.35 * way, y + 0.75, z, 0.5, 0.6, 0.9, 0xc6cac7)
        s.pipe(at(x + 0.6 * way, y + 0.75, z), at(x + 0.62 * way, y + 0.75, z), 0.24, DARK, { sides: 16, capped: true })
      }
    }
    for (const side of [-1, 1]) {
      const s = fine.near(from + 6, y, side * half).use(PAINT, 0.3), w = wall(fine, signs, at(side > 0 ? from : to, y, side * (half + 0.04)), at(side, 0, 0), to - from, 3.2)
      for (const u of [0.75, 9.8]) WALL.door(w, w.near(u), side > 0 ? u : w.long - u, 0x3f6b78)
      WALL.ring(w, w.near(15), side > 0 ? w.long - 0.7 : 0.7)
      for (let k = 0; k <= 5; k++) s.beam(at(from + 0.4 + 3.2 * k, y - 1, side * half), at(from + 0.4 + 3.2 * k, y - 0.06, side * (half + 1.9)), 0.07, 0.12, GREY)
      if (floor) for (const x of [from + 0.1, to - 0.1]) s.beam(at(x, y - 3.3, side * (half + 1.95)), at(x, y, side * (half + 1.95)), 0.14, 0.14, WHITE)
    }
  }
  for (const [x, way] of [[to, 1], [from, -1]]) for (const z of [-24.4, -12.3, 12.4, 24.4]) {
    const s = fine.near(x, 27, z).use(PAINT, 0.4)
    s.pipe(at(x + 0.16 * way, MAIN_DECK, z), at(x + 0.16 * way, ROOF - 0.5, z), 0.075, WHITE, { sides: 10 })
    for (let y = 21; y < ROOF; y += 2) s.box(x + 0.09 * way, y, z, 0.2, 0.06, 0.24, GREY)
  }
  signs.put('muster', at(from - 0.09, MAIN_DECK + 0.8, 21.8), Z, Y, 0.8)
  for (const [x, z] of [[28, 20], [28, 16.4], [31.6, 20], [28, -9], [28, -5.4], [28, 3], [35, 19]]) PROPS.cooler(fine.near(x, ROOF, z), x, z, ROOF - 0.16)
  for (const [x, z] of [[27, 11], [30, 11.5], [34, 13], [27, -13], [30, -17], [38, 20], [38, 16.5], [27, -20]]) PROPS.mushroom(fine.near(x, ROOF, z), x, z, ROOF - 0.16)
  const roof = fine.near(33, ROOF, 0)
  roof.use(LAGGING).run([at(26.4, ROOF - 0.2, 6), at(26.4, ROOF + 0.7, 6), at(26.4, ROOF + 0.7, 23), at(33, ROOF + 0.7, 23), at(33, ROOF - 0.2, 23)], 0.34, STEEL, { sides: 16 })
  for (let k = 0; k < 6; k++) {
    const x = 26.2 + 2.1 * k, z = side => side * 24.2, s = fine.near(x, ROOF, 24)
    for (const side of [1]) {
      s.use(PAINT, 0.1).pipe(at(x - 0.6, ROOF + 0.5, z(side)), at(x + 0.6, ROOF + 0.5, z(side)), 0.33, 0xe6e8e4, { sides: 20, capped: true })
      for (const d of [-0.35, 0, 0.35]) s.hoop(at(x + d, ROOF + 0.5, z(side)), X, 0.335, 0.014, DARK, { segments: 20, sides: 5 })
      s.box(x, ROOF + 0.05, z(side), 1.1, 0.14, 0.6, GREY)
    }
  }
  const b = 9, y = ROOF, s = fine.near(43, ROOF + 3, 0)
  s.use(PAINT, 0.3)
  for (let z = -9.1; z <= 9.2; z += 1.4) s.box(44.1, y + 2.1, z, 0.12, 1.62, 0.13, DARK)
  for (const v of [1.3, 2.9]) { s.box(44.1, y + v, 0, 0.14, 0.1, 18.2, DARK); for (const side of [-1, 1]) s.box(38.1, y + v, side * (b + 0.08), 11.9, 0.1, 0.12, DARK) }
  s.use(PAINT, 0.3)
  for (const z of [-7.6, 7.6]) {
    s.pipe(at(43.6, y + 4.15, z), at(43.6, y + 5, z), 0.05, GREY)
    s.pipe(at(43.4, y + 5.2, z), at(43.95, y + 5.12, z), 0.24, DARK, { sides: 18, end: 0.28, capped: true })
    s.pipe(at(43.94, y + 5.12, z), at(43.97, y + 5.12, z), 0.25, LAMP, { sides: 18, capped: true, kind: LIT })
  }
  for (const z of [5, 5.7]) s.pipe(at(43, y + 4.7, z), at(44.3, y + 4.75, z), 0.05, WHITE, { sides: 14, end: 0.24 })
  s.box(43, y + 4.45, 5.35, 0.3, 0.5, 1, GREY)
  for (const [x, z, tall] of [[33, -8, 5], [33.4, 8, 6], [34, -3, 4.2], [40, -7.6, 3.4], [38.6, 8.2, 4]]) {
    s.pipe(at(x, y + 4.15, z), at(x, y + 4.6, z), 0.06, GREY)
    s.pipe(at(x, y + 4.6, z), at(x, y + 4.6 + tall, z), 0.028, WHITE, { sides: 6, end: 0.008 })
  }
  for (const [x, z, r] of [[36, -5.8, 1.5], [37.5, 6.6, 1.1], [41.5, 5.6, 0.7]]) {
    const c = y + 5 + r * 0.85
    s.use(PAINT, 0.1).hoop(at(x, c, z), Y, r + 0.004, 0.02, 0xc9ccc8, { segments: 32, sides: 5 })
    s.pipe(at(x, c - r * 0.93, z), at(x, c - r * 0.8, z), r * 0.45, GREY, { sides: 20, capped: true })
    s.bolts(at(x, y + 4.17, z), Y, 0.42, 0.03, 8, STEEL)
  }
  mastLadder(fine.near(37, y + 11, 0))
}

function helideck(fine, signs) {
  const c = at(53, 38.6, -16), rim = (r, a, y = 0) => at(c.x + r * Math.cos(a), c.y + y, c.z + r * Math.sin(a))
  signs.put('roof', at(c.x + 7.8, c.y + 0.04, c.z), Z, at(1, 0, 0), 1.3)
  signs.put('weight', at(c.x - 7.7, c.y + 0.04, c.z), Z, at(1, 0, 0), 0.9)
  const s = fine.near(c.x, c.y, c.z).use(PAINT, 0.35)
  for (let k = 0; k < 16; k++) {
    const a = k * Math.PI / 8, p = rim(12.4, a, 0.02)
    s.pipe(p, at(p.x, p.y + 0.12, p.z), 0.13, DARK, { sides: 14, capped: true })
    s.pipe(at(p.x, p.y + 0.12, p.z), at(p.x, p.y + 0.24, p.z), 0.085, 0x7dffb0, { sides: 12, capped: true, kind: LIT })
  }
  for (const r of [3.2, 7.2, 10.2]) for (let k = 0; k < 12; k++) {
    const p = rim(r, k * Math.PI / 6 + 0.2, 0.015)
    s.hoop(p, Y, 0.11, 0.016, STEEL, { segments: 12, sides: 5, kind: METAL })
  }
  for (const a of [2.4, 3.9, 0.1]) {
    const p = rim(13.1, a, 0.2)
    s.box(p.x, p.y - 0.2, p.z, 1.2, 0.08, 1.2, GREY, GRATING)
    s.pipe(p, at(p.x, p.y + 0.8, p.z), 0.08, RED, { sides: 12 })
    const d = at(c.x - p.x, 0, c.z - p.z).setLength(1)
    s.pipe(at(p.x, p.y + 0.85, p.z), at(p.x + d.x, p.y + 1.05, p.z + d.z), 0.09, RED, { sides: 14, end: 0.06 })
    s.wheel(at(p.x - d.x * 0.2, p.y + 0.85, p.z - d.z * 0.2), d, 0.16, RED)
  }
  for (let k = -10; k <= 10; k += 1.25) {
    const half = Math.min(11, 15 - Math.abs(k) * 0.8)
    s.girder(at(c.x + k, c.y - 0.62, c.z - half), at(c.x + k, c.y - 0.62, c.z + half), 0.16, 0.24, GREY)
  }
  for (let k = 0; k < 16; k++) s.hoop(at(c.x, c.y - 0.55, c.z), Y, 12.3, 0.09, GREY, { segments: 4, sides: 8, from: k * Math.PI / 8, sweep: Math.PI / 8 })
}

function derrick(fine, signs) {
  const mid = -1, f = DRILL_FLOOR, foot = 6.4, top = CROWN - 4, half = v => foot + (2.1 - foot) * v
  for (let k = 0; k <= 13; k++) {
    const v = k / 13, y = f + (top - f) * v, r = half(v), s = fine.near(mid, y, 0).use(PAINT, 0.6)
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      s.box(mid + a * (r - 0.3), y, b * (r + 0.23), 0.95, 0.75, 0.035, 0xb3babb)
      s.box(mid + a * (r + 0.23), y, b * (r - 0.3), 0.035, 0.75, 0.95, 0xb3babb)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        s.pipe(at(mid + a * (r - 0.6 + 0.26 * i), y - 0.24 + 0.24 * j, b * (r + 0.25)), at(mid + a * (r - 0.6 + 0.26 * i), y - 0.24 + 0.24 * j, b * (r + 0.28)), 0.03, STEEL, { sides: 6, capped: true })
        s.pipe(at(mid + a * (r + 0.25), y - 0.24 + 0.24 * j, b * (r - 0.6 + 0.26 * i)), at(mid + a * (r + 0.28), y - 0.24 + 0.24 * j, b * (r - 0.6 + 0.26 * i)), 0.03, STEEL, { sides: 6, capped: true })
      }
    }
    if (k < 13) {
      const on = half((k + 1) / 13), high = f + (top - f) * (k + 1) / 13
      for (const [i, [thick, hex]] of [[0.09, GREY], [0.06, RED], [0.03, BLACK], [0.03, BLACK], [0.022, STEEL]].entries()) s.pipe(at(mid + r + 0.12, y, 1.6 + 0.24 * i), at(mid + on + 0.12, high, (1.6 + 0.24 * i) * Math.min(1, on / 2.8)), thick, hex, { sides: 8 })
      s.box(mid + r + 0.05, y, 2.1, 0.08, 0.1, 1.6, STEEL)
    }
    if (k % 2 && k < 12) for (const a of [-1, 1]) floodlight(s, at(mid + a * r, y + 0.5, a * r * 0.98), at(-a, -1.4, -a), DARK)
  }
  for (const z of [-0.95, 0.95]) for (let y = f + 1; y < top - 3; y += 8) fine.near(mid, y, 0).use(METAL).beam(at(mid + 1.2, y, z), at(mid + 1.2, Math.min(y + 8, top - 1), z), 0.22, 0.16, STEEL)
  const floor = fine.near(mid, f, 0).use(PAINT, 0.7)
  floor.pipe(at(mid, f, 0), at(mid, f + 0.22, 0), 1.35, YELLOW, { sides: 32, capped: true })
  floor.pipe(at(mid, f + 0.22, 0), at(mid, f + 0.3, 0), 0.75, STEEL, { sides: 28, capped: true, kind: METAL })
  floor.bolts(at(mid, f + 0.22, 0), Y, 1.12, 0.05, 16, STEEL)
  floor.pipe(at(mid, f + 0.3, 0), at(mid, f + 13, 0), 0.075, 0x6d6a66, { sides: 14, kind: PIPE })
  for (const y of [1.3, 10.4]) floor.pipe(at(mid, f + y, 0), at(mid, f + y + 0.5, 0), 0.11, 0x807a72, { sides: 14, kind: PIPE })
  floor.block([mid - 3.7, f + 0.05, -0.7], [mid - 2.2, f + 0.4, 0.7], ORANGE)
  floor.block([mid - 3.3, f + 0.4, -0.35], [mid - 2.6, f + 2.3, 0.35], ORANGE)
  floor.block([mid - 2.6, f + 1.1, -0.5], [mid - 1, f + 1.8, 0.5], DARK)
  floor.pipe(at(5, f + 1.4, -3.2), at(5, f + 1.4, 3.2), 0.9, 0x5d5a55, { sides: 30, kind: METAL })
  for (let k = 0; k < 40; k++) floor.hoop(at(5, f + 1.4, -2.9 + 0.148 * k), Z, 0.93, 0.055, 0x3f3b37, { segments: 24, sides: 4, kind: METAL })
  for (const z of [-3.3, 3.3]) floor.pipe(at(5, f + 1.4, z - 0.15), at(5, f + 1.4, z + 0.15), 1.4, YELLOW, { sides: 32, capped: true })
  for (const z of [-4.4, 4.2]) floor.box(5, f + 1, z, 2.6, 1.9, 1.4, BLUE)
  floor.slack(at(mid + 5.4, f + 17, 2), at(mid + 0.6, f + 24, 0.4), 6, 0.09, BLACK, { segments: 20, sides: 10, kind: RUBBER })
  for (const [x, z] of [[-11.8, -6.4], [-11.8, 6.4], [-8.6, -11]]) PROPS.drums(fine.near(x, f, z), x, z, f)
  for (const [x, z] of [[-10, 8.5], [9, 0]]) PROPS.tote(fine.near(x, f, z), x, z, f)
  PROPS.gas(fine.near(-10.4, f, -8), -10.4, -8, f)
  dress(wall(fine, signs, at(10.7, f, -5.36), at(-1, 0, 0), 4.4, 3.4), 41, { doors: 3 })
  dress(wall(fine, signs, at(6, f, 11.05), X, 4.4, 3.2), 42, { doors: 3 })
  dress(wall(fine, signs, at(mid - 6.8, f, 6.83), X, 13.6, 6), 44, { doors: 6, names: ['hats', 'loads'] })
  dress(wall(fine, signs, at(mid + 6.8, f, -6.83), X.clone().negate(), 13.6, 6), 45, { doors: 6, names: ['noise', 'loads'] })
  const under = fine.near(0, 25, 0)
  for (const z of [-9, 9]) for (const [k, r] of [0.2, 0.14, 0.1].entries()) {
    under.use(PAINT, 0.6).run([at(-12, MAIN_DECK, z + 0.5 * k), at(-12, 27.6 + 0.4 * k, z + 0.5 * k), at(10, 27.6 + 0.4 * k, z + 0.5 * k), at(10, MAIN_DECK, z + 0.5 * k)], r, [GREY, YELLOW, RED][k], { sides: 12 })
    under.flange(at(-4 + 3 * k, 27.6 + 0.4 * k, z + 0.5 * k), X, r, GREY)
    under.valve(at(-12, 22, z + 0.5 * k), Y, r, GREY, RED, at(-1, 0, 0))
  }
  for (const z of [-6.83, 6.83]) dress(wall(fine, signs, at(z > 0 ? -6 : 4, 20.6, z), at(Math.sign(z), 0, 0), 10, 6), z + 50, { doors: 5 })
}

function pipeEnds(fine) {
  for (const [z0, long, rows, r] of [[-9.5, 13, 5, 0.16], [-4.4, 12, 4, 0.24], [4.6, 13, 5, 0.16], [9.6, 12, 4, 0.27]]) for (let row = 0; row < rows; row++) for (let k = 0; k < Math.floor(4.4 / (2 * r)) - 1; k++) {
    const slip = 0.5 * chance(k * 7 + row * 31 + z0), y = MAIN_DECK + 1.2 + r + row * r * 1.78, z = z0 - 2.2 + 0.2 + r + 2 * r * k + (row % 2 ? r : 0)
    for (const end of [-1, 1]) {
      const x = -26 + end * long / 2 - slip, s = fine.near(x, y, z).use(PIPE, 0.4)
      s.pipe(at(x - end * 0.55, y, z), at(x - end * 0.02, y, z), r * 1.09, 0x6b6660, { sides: 12 })
      s.use(PAINT, 0.4).hoop(at(x, y, z), X, r * 0.86, r * 0.17, z0 < 0 ? 0xb3271a : 0x2458a0, { segments: 12, sides: 6 })
    }
  }
}

function flare(fine) {
  const root = at(1 - HALF_LONG, MAIN_DECK + 2, 3 - HALF_WIDE), tip = FLARE.clone().add(at(0.6, -1.6, 0.6)), along = tip.clone().sub(root), out = at(along.z, 0, -along.x).setLength(1)
  for (let k = 0; k < 16; k++) {
    const a = root.clone().addScaledVector(along, k / 16), b = root.clone().addScaledVector(along, (k + 1) / 16), s = fine.near(a.x, a.y, a.z).use(PAINT, 0.8), up = at(0, 0.62 - 0.02 * k, 0)
    s.beam(a.clone().add(up), b.clone().add(up), 0.7, 0.04, GREY, { capped: true, kind: GRATING })
    for (const e of [-0.4, 0.4]) {
      const p = a.clone().add(up).addScaledVector(out, e), q = b.clone().add(up).addScaledVector(out, e)
      for (const v of [0.55, 1.05]) s.pipe(p.clone().add(at(0, v, 0)), q.clone().add(at(0, v, 0)), 0.02, YELLOW, { sides: 5 })
      s.pipe(p, p.clone().add(at(0, 1.05, 0)), 0.02, YELLOW, { sides: 5 })
    }
    s.flange(a.clone().add(at(0, 0.2, 0)), along.clone().normalize(), 0.11, GREY)
  }
  const s = fine.near(tip.x, tip.y, tip.z).use(METAL, 1)
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; s.pipe(at(FLARE.x + 0.5 * Math.cos(a), FLARE.y - 0.3, FLARE.z + 0.5 * Math.sin(a)), at(FLARE.x + 0.62 * Math.cos(a), FLARE.y + 0.25, FLARE.z + 0.62 * Math.sin(a)), 0.05, 0x4a3a32, { sides: 8 }) }
  s.hoop(at(FLARE.x, FLARE.y - 0.35, FLARE.z), Y, 0.62, 0.05, 0x4a3a32, { segments: 20 })
}

function cranePedestals(fine, signs) {
  for (const { at: { x, z } } of CRANES) {
    const s = fine.near(x, 28, z).use(PAINT, 0.6), side = Math.sign(z)
    for (const y of [MAIN_DECK + 0.1, MAIN_DECK + 6.5, MAIN_DECK + 12.6]) { s.pipe(at(x, y - 0.08, z), at(x, y + 0.08, z), 2, YELLOW, { sides: 32, capped: true }); s.bolts(at(x, y + 0.08, z), Y, 1.86, 0.06, 28, STEEL) }
    s.pipe(at(x + 1.82, MAIN_DECK, z), at(x + 1.82, MAIN_DECK + 12.6, z), 0.08, GREY)
    s.pipe(at(x + 1.78, MAIN_DECK, z + 0.4), at(x + 1.78, MAIN_DECK + 12.6, z + 0.4), 0.04, BLACK)
    signs.put('swl', at(x, MAIN_DECK + 9.4, z - side * 1.76), at(-side, 0, 0), Y, 0.8)
    signs.put('loads', at(x, MAIN_DECK + 2, z - side * 1.76), at(-side, 0, 0), Y, 0.7)
    s.handrail(Array.from({ length: 12 }, (_, i) => at(x + 3 * Math.cos(i * Math.PI / 6), MAIN_DECK + 12.9, z + 3 * Math.sin(i * Math.PI / 6))), undefined, true)
  }
}

export async function fitOut(fine, signs) {
  for (const part of [legs, underdeck, deckEdge, modules, containers, deckGear, quarters, helideck, derrick, pipeEnds, fitBoats, flare, cranePedestals]) {
    part(fine, signs)
    await new Promise(resolve => setTimeout(resolve))
  }
}

export function fitCrane(s, { base, foot, head, mast }) {
  s.handrail([at(-5.5, base + 3.6, -1.8), at(1.4, base + 3.6, -1.8)])
  s.handrail([at(-5.5, base + 3.6, 1.8), at(1.4, base + 3.6, 1.8)])
  s.box(-2, base + 0.45, -2.5, 7, 0.05, 1.1, GREY, GRATING)
  s.handrail([at(-5.4, base + 0.5, -3), at(1.4, base + 0.5, -3)])
  for (const [x, r] of [[-4, 0.7], [-1.6, 0.6]]) {
    s.pipe(at(x, base + 4.4, -1), at(x, base + 4.4, 1), r, 0x4a4541, { sides: 24, kind: METAL })
    for (let k = 0; k < 16; k++) s.hoop(at(x, base + 4.4, -0.9 + 0.12 * k), Z, r + 0.02, 0.045, 0x33302d, { segments: 20, sides: 4, kind: METAL })
    for (const z of [-1.1, 1.1]) s.pipe(at(x, base + 4.4, z - 0.06), at(x, base + 4.4, z + 0.06), r * 1.4, ORANGE, { sides: 24, capped: true })
  }
  for (const v of [1.4, 3]) s.box(2.86, base + v, 2.8, 0.14, 0.08, 1.7, DARK)
  s.beam(at(2.95, base + 1.5, 2.6), at(2.93, base + 2.7, 3), 0.02, 0.03, BLACK)
  const along = head.clone().sub(foot), step = along.clone().multiplyScalar(1 / 30), over = at(-along.y, along.x, 0).setLength(0.1)
  for (let k = 0; k < 30; k++) {
    const a = foot.clone().addScaledVector(step, k), b = a.clone().add(step)
    s.beam(a.clone().sub(over), b.clone().sub(over), 0.5, 0.03, GREY, { kind: GRATING })
    if (k % 6 === 5) floodlight(s, a.clone().addScaledVector(over, -9), at(0.2, -1, 0), DARK)
  }
  s.use(METAL)
  for (const z of [-0.25, 0.25]) {
    s.pipe(at(-1.6, base + 5, z), mast.clone().setZ(z), 0.025, 0x33302d, { sides: 5 })
    s.pipe(at(-4, base + 5, z), head.clone().add(at(0, 0.6, z)), 0.025, 0x33302d, { sides: 5 })
  }
  s.pipe(at(mast.x, mast.y, -0.7), at(mast.x, mast.y, 0.7), 0.42, DARK, { sides: 20, capped: true })
  s.use(PAINT, 0.5)
}
