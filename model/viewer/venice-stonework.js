import { BRICK, COURSED, EXPOSED, GLASS, IVY, LEAF, METAL, PAVING, PLASTER, Pile, STACKED, STONE, TILES, WOOD } from './masonry.js'
import { pour } from './venice-parts.js'
import { CROWN, QUAY, SPRINGS, chance, plan } from './venice-land.js'
import { BRIDGES, CHURCH, TOWER, WALLS } from './venice-sight.js'
import * as THREE from 'three'

const { cos, sin, PI, hypot, sqrt, abs, max, min } = Math
const ISTRIAN = [0.86, 0.85, 0.80], IRON = [0.032, 0.036, 0.034], BED = -3.2

function paving(pile, flat) {
  const ring = Array.from({ length: flat.length / 2 }, (_, i) => new THREE.Vector2(flat[2 * i], flat[2 * i + 1])), many = ring.length, turn = THREE.ShapeUtils.area(ring) > 0
  pile.of(PAVING, [1, 1, 1], 0.2)
  const first = ring.map(({ x, y }) => pile.point([x, QUAY, y], [0, 1, 0], x, y))
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ring, [])) {
    const up = (ring[b].x - ring[a].x) * (ring[c].y - ring[a].y) - (ring[c].x - ring[a].x) * (ring[b].y - ring[a].y) < 0
    pile.index.push(first[a], ...up ? [first[b], first[c]] : [first[c], first[b]])
  }
  for (let i = 0; i < many; i++) {
    const p = ring[i], q = ring[(i + 1) % many], long = p.distanceTo(q), ux = (q.x - p.x) / long, uz = (q.y - p.y) / long, side = turn ? 1 : -1, nx = uz * side, nz = -ux * side, [a, b] = (q.x - p.x) * nz - (q.y - p.y) * nx > 0 ? [p, q] : [q, p], at = (from, y, out) => [from.x + nx * out, y, from.y + nz * out]
    pile.of(i % 3 ? BRICK : STONE, i % 3 ? [0.8, 0.72, 0.68] : [0.66, 0.64, 0.58], (i * 37 % 255) / 255).face([at(a, BED, 0), at(b, BED, 0), at(b, QUAY - 0.2, 0), at(a, QUAY - 0.2, 0)], [[0, BED], [long, BED], [long, QUAY - 0.2], [0, QUAY - 0.2]])
    pile.of(STONE, ISTRIAN, (i * 91 % 255) / 255)
    pile.mark = COURSED
    pile.face([at(a, QUAY - 0.22, 0.05), at(b, QUAY - 0.22, 0.05), at(b, QUAY + 0.012, 0.05), at(a, QUAY + 0.012, 0.05)]).face([at(a, QUAY + 0.012, 0.05), at(b, QUAY + 0.012, 0.05), at(b, QUAY + 0.012, -0.42), at(a, QUAY + 0.012, -0.42)]).face([at(b, QUAY - 0.22, 0), at(a, QUAY - 0.22, 0), at(a, QUAY - 0.22, 0.05), at(b, QUAY - 0.22, 0.05)])
    pile.mark = 0
  }
}

const RISE = 0.155, GOING = 0.35, FLAT = 0.75, DECK = CROWN + 0.40
const ROUNDED = 0.55, deckAt = s => { const past = abs(s) - FLAT, eased = past > ROUNDED ? past : past < -ROUNDED ? 0 : (past + ROUNDED) ** 2 / (4 * ROUNDED); return max(DECK - eased * RISE / GOING, QUAY) }
function bridge(plot, { x, z, nx, nz, span, wide, kind }, seed) {
  const own = Object.assign(new Pile(), { whose: BRIDGES[seed] }), bars = Object.assign(new Pile(), { whose: BRIDGES[seed] }), half = span / 2, reach = FLAT + (DECK - QUAY) * GOING / RISE, w = wide / 2, rise = CROWN - SPRINGS, r = (half * half + rise * rise) / (2 * rise), under = s => abs(s) < half ? CROWN - r + sqrt(max(r * r - s * s, 0)) : BED, tone = kind ? [0.74, 0.72, 0.66] : [0.92, 0.80, 0.74], face = kind && seed % 2 ? STONE : BRICK
  const stations = [-reach, -half - 0.001, ...Array.from({ length: 41 }, (_, i) => half * 0.9999 * sin(PI / 2 * (i / 20 - 1))), half + 0.001, reach]
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i], b = stations[i + 1], ya = under(a), yb = under(b), ta = deckAt(a), tb = deckAt(b)
    own.of(face, tone, 0.35)
    own.face([[a, ya, w], [b, yb, w], [b, tb, w], [a, ta, w]], [[a, ya], [b, yb], [b, tb], [a, ta]]).face([[b, yb, -w], [a, ya, -w], [a, ta, -w], [b, tb, -w]], [[-b, yb], [-a, ya], [-a, ta], [-b, tb]])
    if (abs(a) <= half && abs(b) <= half) {
      own.of(BRICK, [0.72, 0.62, 0.58], 0.7).face([[a, ya, -w], [b, yb, -w], [b, yb, w], [a, ya, w]], [[-w, a], [-w, b], [w, b], [w, a]])
      const out = (s, y, d) => { const u = [s / r, (y - CROWN + r) / r]; return [s + u[0] * d, y + u[1] * d] }
      own.of(STONE, ISTRIAN, 0.5)
      own.mark = STACKED
      const la = r * Math.asin(a / r), lb = r * Math.asin(b / r)
      for (const f of [1, -1]) {
        const p = [[a, ya], [b, yb], out(b, yb, 0.30), out(a, ya, 0.30)], put = f > 0 ? p : [p[1], p[0], p[3], p[2]]
        own.face(put.map(([s, y]) => [s, y, f * (w + 0.045)]), f > 0 ? [[0, la], [0, lb], [0.3, lb], [0.3, la]] : [[0, lb], [0, la], [0.3, la], [0.3, lb]])
        own.face((f > 0 ? [p[0], p[1]] : [p[1], p[0]]).flatMap(([s, y], k) => k ? [[s, y, f * w], [s, y, f * (w + 0.045)]] : [[s, y, f * (w + 0.045)], [s, y, f * w]]))
        own.face((f > 0 ? [p[3], p[2]] : [p[2], p[3]]).flatMap(([s, y], k) => k ? [[s, y, f * (w + 0.045)], [s, y, f * w]] : [[s, y, f * w], [s, y, f * (w + 0.045)]]).reverse())
      }
      own.mark = 0
    }
  }
  own.of(STONE, ISTRIAN, 0.1)
  for (const s of [-1, 1]) own.box(min(s * half, s * (half - 0.22)), BED, -w - 0.03, max(s * half, s * (half - 0.22)), SPRINGS + 0.06, w + 0.03)
  own.of(PAVING, [1, 1, 1], 0.6).box(-FLAT, DECK - 0.3, -w + 0.04, FLAT, DECK + 0.02, w - 0.04, { bottom: false })
  for (let k = 0; FLAT + k * GOING < reach; k++) for (const s of [-1, 1]) {
    const a = s * (FLAT + k * GOING), b = a + s * GOING, y = DECK - (k + 1) * RISE + 0.02
    if (y < QUAY) continue
    own.of(PAVING, [1, 1, 1], 0.6).box(min(a, b), y - RISE - 0.02, -w + 0.04, max(a, b), y, w - 0.04, { back: false, bottom: false })
    own.of(STONE, ISTRIAN, 0.3).box(min(b + s * 0.02, b - s * 0.09), y - RISE + 0.03, -w + 0.03, max(b + s * 0.02, b - s * 0.09), y + 0.006, w - 0.03, { bottom: false })
  }
  const line = [-reach, -FLAT - ROUNDED, ...[-0.6, -0.2, 0.2, 0.6].map(k => -FLAT + k * ROUNDED), ...[-0.6, -0.2, 0.2, 0.6].map(k => FLAT + k * ROUNDED), FLAT + ROUNDED, reach], LINKS = 16
  for (const f of [-1, 1]) {
    if (kind) {
      own.of(METAL, IRON)
      for (let k = 0; k < line.length - 1; k++) {
        const a = line[k], b = line[k + 1]
        for (const [up, thick] of [[0.10, 0.018], [0.80, 0.014], [0.98, 0.028]]) own.bar([a, deckAt(a) + up, f * (w - 0.10)], [b, deckAt(b) + up, f * (w - 0.10)], thick, 10)
      }
      {
        bars.of(METAL, IRON)
        const a = -reach, long = 2 * reach, posts = 8 * Math.round(long / 1.04)
        for (let i = 0; i <= posts; i++) { const s = a + long * i / posts, main = i % 8 === 0; bars.bar([s, deckAt(s) - 0.05, f * (w - 0.10)], [s, deckAt(s) + 0.98, f * (w - 0.10)], main ? 0.022 : 0.008, main ? 12 : 6) }
        for (let i = 0; i < posts; i += 2) { const s = a + long * (i + 1) / posts, y = deckAt(s) + 0.89; for (let q = 0; q < LINKS; q++) { const t = 2 * PI * q / LINKS, u = 2 * PI * (q + 1) / LINKS; bars.bar([s + 0.075 * cos(t), y + 0.075 * sin(t), f * (w - 0.10)], [s + 0.075 * cos(u), y + 0.075 * sin(u), f * (w - 0.10)], 0.007, 5) } }
      }
    } else for (let k = 0; k < line.length - 1; k++) {
      const a = line[k], b = line[k + 1], ya = deckAt(a), yb = deckAt(b), outer = f * w, inner = f * (w - 0.24), high = 0.86, at = (s, y, t) => [s, y, t]
      own.of(BRICK, tone, 0.35)
      const wall = (t, way) => { const p = [at(a, ya, t), at(b, yb, t), at(b, yb + high, t), at(a, ya + high, t)], m = p.map(([s, y]) => [way * s, y]); own.face(way > 0 ? p : [p[1], p[0], p[3], p[2]], way > 0 ? m : [m[1], m[0], m[3], m[2]]) }
      wall(outer, f)
      wall(inner, -f)
      own.of(STONE, ISTRIAN, 0.15)
      own.mark = COURSED
      const t0 = min(outer, inner) - 0.05, t1 = max(outer, inner) + 0.05, over = high + 0.13
      own.face([at(a, ya + over, t1), at(b, yb + over, t1), at(b, yb + over, t0), at(a, ya + over, t0)]).face([at(a, ya + high, t1), at(b, yb + high, t1), at(b, yb + over, t1), at(a, ya + over, t1)]).face([at(b, yb + high, t0), at(a, ya + high, t0), at(a, ya + over, t0), at(b, yb + over, t0)]).face([at(b, yb + high, t1), at(a, ya + high, t1), at(a, ya + high, t0), at(b, yb + high, t0)])
      own.mark = 0
    }
    own.of(STONE, ISTRIAN, 0.4)
    for (const s of [-1, 1]) own.box(s * reach - 0.19, QUAY - 0.1, f * (w - 0.12) - 0.19, s * reach + 0.19, QUAY + 1.12, f * (w - 0.12) + 0.19, { bottom: false }).turned(s * reach, f * (w - 0.12), [[QUAY + 1.12, 0.13], [QUAY + 1.15, 0.13], [QUAY + 1.17, 0.085], [QUAY + 1.19, 0.085], ...Array.from({ length: 15 }, (_, i) => { const a = 0.48 + (PI - 0.485) * i / 14; return [QUAY + 1.345 - 0.18 * cos(a), 0.18 * sin(a)] })], 28)
  }
  const lies = ([s, y, t]) => [x + s * nx - t * nz, y, z + s * nz + t * nx]
  pour(plot.base, own, lies)
  pour(plot.fine, bars, lies)
}

/** what is left standing of an arch on either bank once its middle has gone, seen in section */
export function brokenEnds(pile, { x, z, nx, nz, span, wide, kind }, cut) {
  const own = new Pile(), half = span / 2, w = wide / 2, rise = CROWN - SPRINGS, r = (half * half + rise * rise) / (2 * rise), from = cut + 0.34, random = chance(Math.round(31 * x + 17 * z)), under = s => CROWN - r + sqrt(max(r * r - s * s, 0))
  own.mark = EXPOSED
  for (const side of [-1, 1]) {
    const low = under(from), high = deckAt(from) - 0.03, t = side * w
    own.of(kind ? STONE : BRICK, kind ? [0.52, 0.49, 0.43] : [0.74, 0.62, 0.55], random(), 0.8).face([[side * from, low, t], [side * from, low, -t], [side * from, high, -t], [side * from, high, t]].map(([s, y, a]) => [s, y, a]).reverse())
    for (let k = 0; k < 34; k++) {
      const y = low + (high - low) * random(), a = (2 * random() - 1) * (w - 0.2), long = 0.12 + 0.34 * random(), high_ = 0.05 + 0.10 * random(), deep = 0.10 + 0.16 * random(), s0 = side * from, s1 = side * (from - long)
      own.of(random() < 0.6 ? BRICK : STONE, random() < 0.6 ? [0.86, 0.73, 0.66] : [0.66, 0.63, 0.56], random(), 0.8).box(min(s0, s1), y, a - deep, max(s0, s1), min(y + high_, high), a + deep)
    }
  }
  pour(pile, own, ([s, y, t]) => [x + s * nx - t * nz, y, z + s * nz + t * nx])
}

function gardenWall({ base: pile, fine, leaves: green, sprays }, [ax, az, bx, bz], k) {
  const random = chance(900 + k), long = hypot(bx - ax, bz - az), ux = (bx - ax) / long, uz = (bz - az) / long, high = QUAY + 2.2 + 1.0 * random(), own = new Pile(), stems = new Pile(), leaves = new Pile(), tufts = new Pile(), lies = ([s, y, t]) => [ax + s * ux - t * uz, y, az + s * uz + t * ux]
  for (const one of [own, stems, leaves, tufts]) one.whose = WALLS[k]
  own.of(random() < 0.6 ? BRICK : PLASTER, random() < 0.5 ? [0.9, 0.8, 0.74] : [0.55, 0.33, 0.22], random(), 0.8).box(0, BED, -0.17, long, high, 0.17, { bottom: false })
  own.of(STONE, [0.70, 0.68, 0.61], random())
  own.mark = COURSED
  own.box(-0.02, high, -0.21, long + 0.02, high + 0.05, 0.21).box(-0.02, high + 0.05, -0.25, long + 0.02, high + 0.12, 0.25)
  own.mark = 0
  leaves.mark = tufts.mark = IVY
  const vines = random() < 0.62 ? Math.round(long * (3 + 6 * random())) : 0
  for (let v = 0; v < vines; v++) {
    const f = random() < 0.5 ? 1 : -1, from = long * random(), hangs = 0.3 + 1.9 * random() ** 1.8, wanders = 0.5 * (random() - 0.5), many = Math.round(12 + 26 * hangs)
    stems.of(METAL, [0.085, 0.060, 0.038])
    for (let k = 0; k < 4; k++) { const at = q => [from + wanders * q + 0.03 * sin(9 * q + v), high + 0.16 - hangs * q, f * (0.265 - 0.075 * min(4 * q, 1))]; stems.bar(at(k / 4), at((k + 1) / 4), 0.007 - 0.001 * k, 5) }
    for (let i = 0; i < many; i++) {
      const down = random(), r = 0.034 + 0.030 * random(), a = 6.283 * random(), g = (0.55 + 0.8 * random()) * (1 - 0.35 * down), x = from + wanders * down + 0.16 * (random() - 0.5), y = high + 0.20 - hangs * down + 0.05 * random(), t = f * (0.20 + 0.10 * random() * (1 - 0.6 * down) + 0.10 * max(0.3 - down, 0)), c = cos(a), q = sin(a), tip = 0.7 * r * (random() - 0.3)
      const leaf = (into, r) => into.of(LEAF, [0.060 * g, 0.120 * g, 0.022 * g]).face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i_, j]) => [x + r * (i_ * c - j * q) * f, y + r * (i_ * q + j * c), t + f * tip * (j + i_)]), [[0, 0], [1, 0], [1, 1], [0, 1]])
      leaf(leaves, r)
      if (i % 5 === 0) leaf(tufts, 2.2 * r)
    }
  }
  pour(pile, own, lies)
  pour(fine, stems, lies)
  pour(green, leaves, lies)
  pour(sprays, tufts, lies)
}

const LEAD = [0.30, 0.34, 0.36]
function church(pile, { x, z, long, wide, high }) {
  const own = Object.assign(new Pile(), { whose: CHURCH }), h = high, w = wide / 2, l = long / 2, white = [0.90, 0.88, 0.82], g = QUAY, aisle = 9.5, nave = w * 0.62
  own.of(BRICK, [0.95, 0.86, 0.80], 0.3).box(-w, g, -l, w, aisle, l - 0.6, { bottom: false }).box(-nave, aisle, -l, nave, h, l - 0.6, { bottom: false })
  own.of(TILES, [1, 1, 1], 0.4)
  for (const s of [-1, 1]) {
    const roofOf = (x0, y0, x1, y1) => own.face(s > 0 ? [[x1, y1, l - 0.4], [x1, y1, -l - 0.3], [x0, y0, -l - 0.3], [x0, y0, l - 0.4]] : [[x1, y1, -l - 0.3], [x1, y1, l - 0.4], [x0, y0, l - 0.4], [x0, y0, -l - 0.3]], s > 0 ? [[-l, 0], [l, 0], [l, 7], [-l, 7]] : [[l, 0], [-l, 0], [-l, 7], [l, 7]])
    roofOf(0, h + nave * 0.45, s * (nave + 0.5), h - 0.1)
    roofOf(s * nave, aisle + 1.9, s * (w + 0.5), aisle - 0.1)
  }
  const front = l - 0.6
  own.of(STONE, white, 0.6).box(-w - 0.2, g, front, w + 0.2, aisle + 0.4, front + 0.6, { back: true, bottom: false }).box(-nave - 0.5, aisle + 0.4, front, nave + 0.5, h + 0.2, front + 0.6)
  for (const s of [-1, 1]) own.face(s > 0 ? [[nave + 0.5, aisle + 0.4, front + 0.55], [w + 0.2, aisle + 0.4, front + 0.55], [nave + 0.5, aisle + 3.4, front + 0.55]] : [[-w - 0.2, aisle + 0.4, front + 0.55], [-nave - 0.5, aisle + 0.4, front + 0.55], [-nave - 0.5, aisle + 3.4, front + 0.55]])
  own.box(-w - 0.5, g, front + 0.6, w + 0.5, g + 0.35, front + 2.6, { back: false, bottom: false }).box(-w - 0.2, g + 0.35, front + 0.6, w + 0.2, g + 0.7, front + 2.2, { back: false, bottom: false })
  for (const at of [-0.84, -0.36, 0.36, 0.84]) {
    const c = at * (nave + 0.1), f = front + 0.95
    own.box(c - 0.72, g + 0.7, f - 0.5, c + 0.72, g + 2.5, f + 0.72, { back: false, bottom: false }).turned(c, f, [[g + 2.5, 0.66], [g + 2.65, 0.66], [g + 2.8, 0.52], [g + 8, 0.52], [h - 2.0, 0.44], [h - 1.95, 0.52], [h - 1.5, 0.58], [h - 1.1, 0.72], [h - 0.9, 0.74]], 18)
  }
  own.box(-nave - 0.8, h - 0.9, front, nave + 0.8, h + 0.2, front + 1.7).box(-nave - 1.1, h + 0.2, front - 0.2, nave + 1.1, h + 0.6, front + 2.05)
  const peak = h + 0.6 + nave * 0.52, eave = nave + 1.1
  own.face([[-eave, h + 0.6, front + 1.5], [eave, h + 0.6, front + 1.5], [0, peak, front + 1.5]])
  for (const s of [-1, 1]) { const a = [s * (eave + 0.05), h + 0.6], b = [0, peak + 0.05], t = 0.42, zf = front + 2.05, zb = front - 0.2, q = (...p) => own.face(s > 0 ? p : p.reverse()); q([b[0], b[1], zf], [a[0], a[1], zf], [a[0], a[1] + t, zf], [b[0], b[1] + t, zf]); q([a[0], a[1] + t, zf], [a[0], a[1] + t, zb], [b[0], b[1] + t, zb], [b[0], b[1] + t, zf]); q([b[0], b[1], zf], [b[0], b[1], zb], [a[0], a[1], zb], [a[0], a[1], zf]) }
  own.box(-1.7, g + 0.7, front + 0.6, 1.7, g + 6.1, front + 0.85, { back: false }).box(-2.0, g + 6.1, front + 0.6, 2.0, g + 6.5, front + 1.15, { back: false })
  own.of(WOOD, [0.12, 0.06, 0.03]).box(-1.25, g + 0.7, front + 0.85, 1.25, g + 5.6, front + 0.90, { back: false })
  own.of(METAL, [0.05, 0.03, 0.018])
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) own.box(s * 0.62 - 0.42, g + 0.95 + k * 1.15, front + 0.90, s * 0.62 + 0.42, g + 1.85 + k * 1.15, front + 0.95, { back: false })
  const cz = -l * 0.42, drum = h + 1.0
  own.of(STONE, [0.84, 0.82, 0.76], 0.2).turned(0, cz, [[h - 2, 6.0], [drum, 6.0], [drum + 0.05, 5.5], [drum + 4.6, 5.5], [drum + 4.65, 6.05], [drum + 5.2, 6.15], [drum + 5.25, 5.75]], 56)
  own.of(METAL, LEAD).turned(0, cz, Array.from({ length: 13 }, (_, i) => { const a = PI / 2 * i / 12.6; return [drum + 5.2 + 6.4 * sin(a), 5.75 * cos(a)] }), 56)
  for (let k = 0; k < 16; k++) { const a = 2 * PI * k / 16; for (let i = 0; i < 8; i++) { const p = PI / 2 * i / 8.8, q = PI / 2 * (i + 1) / 8.8, at = t => [5.80 * cos(t) * cos(a), drum + 5.2 + 6.45 * sin(t), cz + 5.80 * cos(t) * sin(a)]; own.bar(at(p), at(q), 0.09, 4) } }
  own.of(STONE, white, 0.1).turned(0, cz, [[drum + 11.3, 1.25], [drum + 11.6, 1.25], [drum + 11.65, 0.95], [drum + 14.2, 0.95], [drum + 14.25, 1.25], [drum + 14.5, 1.25]], 12)
  own.of(METAL, LEAD).turned(0, cz, [[drum + 14.5, 1.15], [drum + 15.2, 0.95], [drum + 15.9, 0.4], [drum + 16.3, 0.06], [drum + 17.4, 0.05]], 12)
  own.of(METAL, [0.75, 0.50, 0.12]).turned(0, cz, [[drum + 17.0, 0.02], [drum + 17.15, 0.2], [drum + 17.35, 0.24], [drum + 17.55, 0.2], [drum + 17.7, 0.02]], 10).box(-0.04, drum + 17.6, cz - 0.04, 0.04, drum + 19.0, cz + 0.04).box(-0.42, drum + 18.3, cz - 0.04, 0.42, drum + 18.38, cz + 0.04)
  own.of(GLASS, [1, 1, 1], 0.4)
  for (let k = 0; k < 8; k++) { const a = 2 * PI * k / 8, c = cos(a), s = sin(a), at = (u, y) => [5.53 * c - u * s, y, cz + 5.53 * s + u * c]; own.face([at(0.7, drum + 1.0), at(-0.7, drum + 1.0), at(-0.7, drum + 3.8), at(0.7, drum + 3.8)], [[0, 0], [1, 0], [1, 1], [0, 1]]) }
  pour(pile, own, ([a, b, c]) => [x + a, b, z + c])
}

/** a bell tower of brick with an open belfry of white stone under a green spire; its bells hang inside */
function tower(pile, { x, z, wide, high }) {
  const own = Object.assign(new Pile(), { whose: TOWER }), w = wide / 2, shaft = high * 0.68, belfry = shaft + 5.6, brick = [0.98, 0.86, 0.78], g = QUAY
  own.of(STONE, ISTRIAN, 0.3).box(-w - 0.3, g, -w - 0.3, w + 0.3, g + 1.5, w + 0.3, { bottom: false })
  own.of(BRICK, brick, 0.55).box(-w + 0.16, g, -w + 0.16, w - 0.16, shaft, w - 0.16, { bottom: false })
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) own.box(a * (w - 0.45) - 0.45, g, b * (w - 0.45) - 0.45, a * (w - 0.45) + 0.45, shaft, b * (w - 0.45) + 0.45, { bottom: false })
  for (const s of [-1, 1]) { own.box(-0.32, g, s * (w - 0.14) - 0.14, 0.32, shaft, s * (w - 0.14) + 0.14, { bottom: false }).box(s * (w - 0.14) - 0.14, g, -0.32, s * (w - 0.14) + 0.14, shaft, 0.32, { bottom: false }) }
  own.of(STONE, [0.88, 0.86, 0.80], 0.7).box(-w - 0.15, shaft, -w - 0.15, w + 0.15, shaft + 0.5, w + 0.15).box(-w - 0.4, shaft + 0.5, -w - 0.4, w + 0.4, shaft + 0.85, w + 0.4)
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) own.box(a * (w - 0.5) - 0.5, shaft + 0.85, b * (w - 0.5) - 0.5, a * (w - 0.5) + 0.5, belfry, b * (w - 0.5) + 0.5)
  for (const s of [-1, 1]) for (const t of [-0.75, 0.75]) own.turned(t, s * (w - 0.3), [[shaft + 0.85, 0.2], [shaft + 1.0, 0.14], [belfry - 1.7, 0.13], [belfry - 1.5, 0.24]], 9).turned(s * (w - 0.3), t, [[shaft + 0.85, 0.2], [shaft + 1.0, 0.14], [belfry - 1.7, 0.13], [belfry - 1.5, 0.24]], 9)
  const arch = (turned) => { for (const m of [-1, 0, 1]) { const c = m * 1.5, r = 0.62, y = belfry - 1.5; for (let k = 0; k < 8; k++) { const a = PI * k / 8, b = PI * (k + 1) / 8, p = [[c - r * cos(a), y + r * sin(a)], [c - r * cos(b), y + r * sin(b)]], top = belfry + 0.02, x0 = k ? p[0][0] : c - 0.75, x1 = k < 7 ? p[1][0] : c + 0.75; for (const s of [1, -1]) { const q = s > 0 ? [[x0, p[0][1]], [x1, p[1][1]], [x1, top], [x0, top]] : [[x1, p[1][1]], [x0, p[0][1]], [x0, top], [x1, top]]; for (const side of [1, -1]) own.face(q.map(([u, v]) => turned(u, v, side * (w - 0.3) + s * 0.2))) } } } }
  arch((u, v, t) => [u, v, t])
  arch((u, v, t) => [t, v, -u])
  own.box(-w - 0.15, belfry, -w - 0.15, w + 0.15, belfry + 0.45, w + 0.15).box(-w - 0.55, belfry + 0.45, -w - 0.55, w + 0.55, belfry + 0.85, w + 0.55)
  own.of(BRICK, brick, 0.2).box(-w + 0.5, belfry + 0.85, -w + 0.5, w - 0.5, belfry + 3.3, w - 0.5, { bottom: false })
  own.of(STONE, [0.88, 0.86, 0.80], 0.7).box(-w + 0.3, belfry + 3.3, -w + 0.3, w - 0.3, belfry + 3.65, w - 0.3)
  const e = w - 0.35, base = belfry + 3.65, tip = [0, high + 7.5, 0], eaves = [[-e, base, e], [e, base, e], [e, base, -e], [-e, base, -e]]
  own.of(METAL, [0.17, 0.30, 0.24])
  for (let k = 0; k < 4; k++) { own.face([eaves[k], eaves[(k + 1) % 4], tip]); own.bar(eaves[k], tip, 0.07, 5) }
  own.of(METAL, [0.78, 0.53, 0.14]).turned(0, 0, [[tip[1] - 0.3, 0.05], [tip[1], 0.30], [tip[1] + 0.32, 0.34], [tip[1] + 0.62, 0.26], [tip[1] + 0.8, 0.03], [tip[1] + 2.2, 0.03]], 12).box(-0.5, tip[1] + 1.45, -0.03, 0.5, tip[1] + 1.52, 0.03)
  own.of(METAL, [0.10, 0.085, 0.05])
  for (const [a, b] of [[-1.1, 0], [1.1, 0], [0, 1.2]]) own.turned(a, b, [[shaft + 2.3, 0.62], [shaft + 2.4, 0.60], [shaft + 2.8, 0.42], [shaft + 3.3, 0.36], [shaft + 3.45, 0.22], [shaft + 3.5, 0.02], [shaft + 4.6, 0.03]], 14)
  pour(pile, own, ([a, b, c]) => [x + a, b, z + c])
}
/** the carved well in the middle of the square */
function well(pile, x, z) {
  pile.of(STONE, [0.88, 0.86, 0.80], 0.5).turned(x, z, [[QUAY, 1.75], [QUAY + 0.17, 1.75], [QUAY + 0.175, 1.35], [QUAY + 0.34, 1.35], [QUAY + 0.345, 0.80], [QUAY + 0.5, 0.74], [QUAY + 0.95, 0.62], [QUAY + 1.18, 0.82], [QUAY + 1.30, 0.86]], 40)
  pile.of(METAL, IRON).turned(x, z, [[QUAY + 1.30, 0.86], [QUAY + 1.36, 0.70], [QUAY + 1.44, 0.02]], 40)
}

/** quays, bridges, garden walls and the square with its church, added to the islands they stand on */
export function layStone(town) {
  const ground = plan.blocks.map(flat => { const pile = new Pile(); paving(pile, flat); return pile })
  plan.walls.forEach((wall, k) => gardenWall(town.at((wall[0] + wall[2]) / 2, (wall[1] + wall[3]) / 2), wall, k))
  plan.bridges.forEach((one, k) => bridge(town.at(one.x, one.z), one, k))
  const own = new Pile()
  church(own, plan.church)
  tower(own, plan.tower)
  well(own, 229, -48)
  return [own, ...ground]
}
