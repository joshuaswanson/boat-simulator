import { HALF_WIDE, MAIN_DECK } from './platform.js'
import { CANVAS, DECK, GELCOAT, GRATING, METAL, PAINT, RUBBER, at } from './steel.js'

const ORANGE = 0xf0600e, DOOR = 0xe2560a, YELLOW = 0xd99a12, GREY = 0x8f979a, DARK = 0x2e3437, BLACK = 0x15181a, STEEL = 0xa9adab, BRASS = 0x8b6f35, WHITE = 0xe9e8e0, TAPE = 0xf4f5f0, TINTED = 0x0b1013, ROPE = 0xe2dcc6, BLUE = 0x1f4d78
const X = at(1, 0, 0), Y = at(0, 1, 0), Z = at(0, 0, 1)
const HALF = 4.2, BEAM = 1.5, DRAFT = 1.25, HEADROOM = 1.3, OUT = 3.6, HOOKS = 0.69, TOWER = { x: -0.42 * HALF, long: 0.8, wide: 0.64, tall: 0.62 }
const SPOTS = [[28, 1], [37, 1], [-22, 1], [31, -1], [-12, -1], [-22, -1]]
const DOOR_AT = 0.155 * HALF
export const BOAT_DOORS = SPOTS.map(([x, side]) => [x + DOOR_AT, side])
const share = (x, from, to) => Math.min(Math.max((x - from) / (to - from), 0), 1)
const bent = (x, power) => Math.sign(x) * Math.abs(x) ** power

const halfBeam = f => {
  const wide = BEAM * (f < 0 ? 1 - 0.2 * (-f) ** 3 : (1 - f ** 2.7) ** 0.62), inFromStern = Math.min((f + 1) * HALF, 0.35)
  return Math.max(wide - 0.35 + Math.sqrt(0.35 ** 2 - (0.35 - inFromStern) ** 2), 0)
}
const sheer = f => 0.06 * f * f + 0.26 * Math.max(f, 0) ** 2.4
const keel = f => -DRAFT + 0.62 * share(-f, 0.5, 1) ** 1.6 + 1.3 * share(f, 0.4, 1) ** 2.8
const hullPower = f => 2 / (2.7 - 1.35 * share(f, 0.15, 1))
const roofHeight = f => HEADROOM * (1 - share(f, 0.25, 0.985) ** 2.3) ** 0.72 * (1 - share(-f, 0.6, 0.985) ** 3) ** 0.5
const BOXY = 0.5

const hullAt = (f, a) => at(f * HALF, sheer(f) + (keel(f) - sheer(f)) * Math.sin(a) ** hullPower(f), halfBeam(f) * bent(Math.cos(a), hullPower(f)))
const canopyAt = (f, a) => {
  const up = Math.max(Math.sin(a), 0) ** BOXY
  return at(f * HALF, sheer(f) + 0.02 + roofHeight(f) * up, Math.max(halfBeam(f) - 0.07, 0.01) * bent(Math.cos(a), BOXY) * (1 - 0.15 * up))
}
const facing = (a, side) => side > 0 ? a : Math.PI - a
const hullSide = side => (f, deep) => hullAt(f, facing(Math.asin(deep ** (1 / hullPower(f))), side))
const canopySide = side => (f, high) => canopyAt(f, facing(Math.asin(high ** (1 / BOXY)), side))
const canopyTop = (f, z) => canopyAt(f, Math.acos(bent(Math.max(-1, Math.min(1, z / (0.85 * (halfBeam(f) - 0.07)))), 1 / BOXY)))
const towerAt = (angle, high) => {
  const slim = 1 - 0.13 * high
  return at(TOWER.x + TOWER.long * slim * bent(Math.cos(angle), 0.36), sheer(-0.42) + HEADROOM - 0.12 + (TOWER.tall + 0.12) * high, TOWER.wide * slim * bent(Math.sin(angle), 0.36))
}
const towerFace = (end, side) => Object.assign((u, high) => {
  const lean = towerAt(0, high), slim = 1 - 0.13 * high, rounded = (1 - Math.abs(u) ** 5.5) ** (1 / 5.5)
  return end ? at(TOWER.x + end * TOWER.long * slim * rounded, lean.y, u * TOWER.wide * slim) : at(TOWER.x + u * TOWER.long * slim, lean.y, side * TOWER.wide * slim * rounded)
}, { core: at(TOWER.x, HEADROOM, 0) })
const steps = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => from + (to - from) * i / count)

function loft(s, place, rows, hex, { kind = GELCOAT, about = at(0, 0, 0), slight = false } = {}) {
  const across = (list, i) => list[Math.min(i + 1, list.length - 1)].clone().sub(list[Math.max(i - 1, 0)])
  const normals = rows.map((row, k) => row.map((_, i) => across(row, i).cross(across(rows.map(r => r[i]), k)).normalize()))
  const outward = rows.reduce((sum, row, k) => sum + row.reduce((t, p, i) => t + normals[k][i].dot(p.clone().sub(about)), 0), 0) > 0
  if (!outward) {
    rows = rows.toReversed()
    normals.reverse().forEach(row => row.forEach(n => n.negate()))
  }
  const color = [hex >> 16 & 255, hex >> 8 & 255, hex & 255], first = s.count, wide = rows[0].length, index = slight ? s.slightIndex : s.index
  s.start(false)
  rows.forEach((row, k) => {
    let along = 0
    row.forEach((p, i) => {
      if (i) along += p.distanceTo(row[i - 1])
      s.corner(p.clone().add(place), normals[k][i], color, kind, p.x, along, 0, 0)
    })
  })
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < wide - 1; i++) {
    const p = first + k * wide + i, q = p + 1, r = p + wide
    index.push(p, q, r + 1, p, r + 1, r)
  }
}

const coreOf = (surface, p) => surface.core ?? at(p.x * 0.8, 0.2, 0)
const outOf = (surface, u, v) => {
  const d = 0.004, p = surface(u, v), n = surface(u + d, v).sub(surface(u - d, v)).cross(surface(u, v + d).sub(surface(u, v - d))).normalize()
  return n.dot(p.clone().sub(coreOf(surface, p))) < 0 ? n.negate() : n
}
const lifted = (surface, u, v, lift) => surface(u, v).addScaledVector(outOf(surface, u, v), lift)

function panel(s, place, surface, [u0, u1], [v0, v1], lift, hex, { kind = GELCOAT, fine = 5, slight = false } = {}) {
  const rim = 0.035, spread = [0, rim, ...steps(rim, 1 - rim, fine).slice(1), 1]
  const rows = spread.map(a => spread.map(b => lifted(surface, u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, a % 1 && b % 1 ? lift : 0)))
  loft(s, place, rows, hex, { kind, slight, about: coreOf(surface, rows[2][2]) })
}

const glazed = (s, place, surface, [u0, u1], [v0, v1], du, dv) => {
  panel(s, place, surface, [u0 - du, u1 + du], [v0 - dv, v1 + dv], 0.022, BLACK, { kind: RUBBER })
  panel(s, place, surface, [u0, u1], [v0, v1], 0.034, TINTED)
}

const each = visit => SPOTS.forEach(([x, side], n) => visit(at(x, MAIN_DECK + 1, side * (HALF_WIDE + OUT)), side, n))

export function mouldBoats(s) {
  each((place, side) => {
    const stations = [...steps(-1, -0.9, 6), ...steps(-0.9, 0.5, 22).slice(1), ...steps(0.5, 1, 20).slice(1)]
    loft(s, place, stations.map(f => steps(0, Math.PI, 36).map(a => hullAt(f, a))), ORANGE)
    loft(s, place, [0, 1].map(k => steps(0, Math.PI, 36).map(a => { const p = hullAt(-1, a); return k ? p.setZ(0) : p })), ORANGE)
    const covered = [...steps(-0.985, -0.6, 14), ...steps(-0.6, 0.25, 12).slice(1), ...steps(0.25, 0.985, 24).slice(1)]
    loft(s, place, covered.map(f => steps(0, Math.PI, 40).map(a => canopyAt(f, a))), ORANGE)
    for (const e of [-1, 1]) loft(s, place, stations.map(f => [0, 0.09].map(d => at(f * HALF, sheer(f) + 0.02, e * Math.max(halfBeam(f) - d, 0)))), ORANGE, { about: at(0, -9, 0) })
    const walls = steps(0, 1, 6), crown = [[0.97, 0.03], [0.9, 0.055], [0.6, 0.075], [0.3, 0.083], [0.02, 0.085]]
    loft(s, place, [...walls.map(h => steps(0, 2 * Math.PI, 48).map(a => towerAt(a, h))), ...crown.map(([shrink, rise]) => steps(0, 2 * Math.PI, 48).map(a => { const p = towerAt(a, 1); return at(TOWER.x + (p.x - TOWER.x) * shrink, p.y + rise, p.z * shrink) }))], ORANGE, { about: at(TOWER.x, 1.3, 0) })
    s.use(GELCOAT).beam(at(-0.86 * HALF, -DRAFT + 0.02, 0).add(place), at(0.45 * HALF, -DRAFT + 0.02, 0).add(place), 0.13, 0.26, ORANGE, { capped: true })
    s.beam(at(-0.86 * HALF, -0.95, 0).add(place), at(-0.5 * HALF, -1.1, 0).add(place), 0.12, 0.5, ORANGE, { capped: true })
    davits(s, place, side)
  })
}

const FRAME = [[-0.6, 0, 0.4, 0], [-0.42, 2.4, 0.3, 2.4], [-0.3, 3.9, 0.4, 3.7], [-0.02, 4.75, 0.72, 4.3], [0.6, 5.2, 1.35, 4.62], [4.42, 5.02, 4.42, 4.72]]

function davits(s, place, side) {
  const spot = (dx, out, high) => at(place.x + dx, MAIN_DECK + high, side * (HALF_WIDE - 0.6 + out))
  s.use(PAINT, 0.45)
  for (const end of [-1, 1]) {
    const dx = end * HOOKS * HALF
    FRAME.slice(1).forEach(([a, b, c, d], k) => {
      const [e, f, g, h] = FRAME[k]
      for (const w of [-0.1, 0.1]) s.face(spot(dx + w, e, f), spot(dx + w, g, h), spot(dx + w, c, d), spot(dx + w, a, b), YELLOW)
      s.beam(spot(dx, e, f), spot(dx, a, b), 0.4, 0.035, YELLOW, { capped: true })
      s.beam(spot(dx, g, h), spot(dx, c, d), 0.4, 0.035, YELLOW, { capped: true })
    })
    s.beam(spot(dx - 0.2, 4.42, 4.87), spot(dx + 0.2, 4.42, 4.87), 0.035, 0.36, YELLOW, { capped: true })
    s.box(place.x + dx, MAIN_DECK + 0.03, side * (HALF_WIDE - 0.7), 0.7, 0.06, 1.3, YELLOW)
  }
  s.pipe(spot(-HOOKS * HALF, 0.05, 4.1), spot(HOOKS * HALF, 0.05, 4.1), 0.13, YELLOW, { sides: 16 })
  s.box(place.x + DOOR_AT, MAIN_DECK, side * (HALF_WIDE + 1.6), 1.5, 0.06, 0.5, GREY, GRATING)
  s.box(place.x + DOOR_AT, MAIN_DECK - 0.07, side * (HALF_WIDE + 1.85), 1.5, 0.16, 0.06, YELLOW)
}

function canopyFittings(s, place, signs, n) {
  const stations = [...steps(-1, -0.9, 5), ...steps(-0.9, 0.5, 14).slice(1), ...steps(0.5, 1, 14).slice(1)], rim = e => stations.map(f => at(f * HALF, sheer(f) - 0.015, e * (halfBeam(f) + 0.02)).add(place))
  const bow = rim(1).slice(0, -1), stern = at(-HALF - 0.02, sheer(-1) - 0.015, 0).add(place)
  s.use(RUBBER).tube([stern, ...bow, at(HALF + 0.03, sheer(1) - 0.015, 0).add(place), ...rim(-1).slice(0, -1).reverse(), stern], 0.085, BLACK, { sides: 12 })
  for (const e of [-1, 1]) {
    const wall = canopySide(e), hull = hullSide(e), pinned = (f, v, lift) => lifted(wall, f, v, lift).add(place)
    panel(s, place, wall, [0.0, 0.31], [0.1, 0.9], 0.022, BLACK, { kind: RUBBER })
    panel(s, place, wall, [0.01, 0.3], [0.125, 0.88], 0.055, DOOR)
    glazed(s, place, (f, v) => lifted(wall, f, v, 0.05), [0.115, 0.195], [0.58, 0.76], 0.008, 0.03)
    s.use(METAL, 0.15)
    s.pipe(pinned(-0.02, 0.93, 0.05), pinned(0.36, 0.92, 0.05), 0.022, STEEL, { sides: 8 })
    for (const f of [0.05, 0.155, 0.26]) s.beam(pinned(f, 0.93, 0.055), pinned(f, 0.8, 0.075), 0.07, 0.025, STEEL, { capped: true })
    for (const f of [0.04, 0.27]) {
      s.pipe(pinned(f, 0.42, 0.05), pinned(f, 0.42, 0.1), 0.035, STEEL, { sides: 10, capped: true })
      s.beam(pinned(f, 0.42, 0.105), pinned(f + (f < 0.1 ? 0.028 : -0.028), 0.36, 0.105), 0.035, 0.02, DARK, { capped: true })
    }
    s.run([pinned(-0.022, 0.25, 0.01), pinned(-0.022, 0.25, 0.09), pinned(-0.022, 0.62, 0.09), pinned(-0.022, 0.62, 0.01)], 0.014, STEEL, { sides: 6 })
    for (const f of [-0.56, -0.4, -0.24]) glazed(s, place, wall, [f, f + 0.075], [0.66, 0.83], 0.008, 0.03)
    for (const f of [0.4, 0.51]) glazed(s, place, wall, [f, f + 0.06], [0.58, 0.76], 0.008, 0.035)
    for (const f of [-0.86, -0.66, -0.46, -0.26, -0.1, 0.36, 0.52, 0.68]) panel(s, place, wall, [f, f + 0.072], [0.05, 0.095], 0.016, TAPE, { fine: 3 })
    for (const f of [-0.9, -0.7, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.68]) panel(s, place, hull, [f, f + 0.072], [0.34, 0.385], 0.012, TAPE, { fine: 3 })
    panel(s, place, hull, [-0.96, 0.9], [0.17, 0.2], 0.012, BLACK, { fine: 36 })

    const text = (id, f, v, tall) => {
      const out = outOf(wall, f, v), along = at(e, 0, 0)
      signs.put(id, pinned(f, v, 0.035), along, out.cross(along), tall)
    }
    text(`boat${n + 1}`, -0.27, 0.42, 0.31)
    text('name', -0.27, 0.215, 0.17)
    text('persons', 0.46, 0.3, 0.14)

    s.use(CANVAS)
    steps(-0.88, 0.72, 10).slice(1).forEach((f, k) => {
      const a = lifted(hull, f - 0.16, 0.13, 0.03).add(place), b = lifted(hull, f, 0.13, 0.03).add(place)
      s.slack(a, b, 0.2, 0.013, ROPE, { segments: 10 })
      const low = a.clone().lerp(b, 0.5).add(at(0, -0.2, e * 0.01))
      s.pipe(low.clone().add(at(-0.07, 0, 0)), low.clone().add(at(0.07, 0, 0)), 0.032, k % 2 ? WHITE : ORANGE, { sides: 10, capped: true })
      s.pipe(a, a.clone().add(at(0, 0, -e * 0.04)), 0.022, STEEL, { sides: 6, kind: METAL })
    })
  }
}

function roofFittings(s, place) {
  const on = (f, z, lift) => canopyTop(f, z).add(place).add(at(0, lift, 0))
  panel(s, place, canopyTop, [-0.2, 0.24], [-0.4, 0.4], 0.014, 0x5b5f5e, { kind: DECK })
  panel(s, place, canopyTop, [0.29, 0.45], [-0.36, 0.36], 0.025, BLACK, { kind: RUBBER })
  panel(s, place, canopyTop, [0.296, 0.444], [-0.335, 0.335], 0.07, DOOR)
  s.use(METAL, 0.1)
  s.wheel(on(0.37, 0, 0.13), Y, 0.12, STEEL)
  s.pipe(on(0.37, 0, 0.05), on(0.37, 0, 0.13), 0.02, STEEL, { sides: 6 })
  for (const e of [-1, 1]) {
    const rail = steps(-0.19, 0.5, 6)
    s.tube([on(-0.19, 0.6 * e, 0), ...rail.map(f => on(f, 0.6 * e, 0.17)), on(0.5, 0.6 * e, 0)], 0.017, STEEL, { sides: 7 })
    for (const f of rail.slice(1, -1)) s.pipe(on(f, 0.6 * e, 0), on(f, 0.6 * e, 0.17), 0.014, STEEL, { sides: 6 })
    const spray = steps(-0.75, 0.6, 14)
    s.tube(spray.map(f => on(f, 0.86 * e, 0.05)), 0.019, STEEL, { sides: 7 })
    for (const f of spray.filter((_, i) => i % 2)) {
      s.pipe(on(f, 0.86 * e, 0.05), on(f, 0.86 * e, 0.11), 0.016, BRASS, { sides: 6, capped: true })
      s.box(...on(f, 0.86 * e, 0.02).toArray(), 0.05, 0.05, 0.07, STEEL)
    }
  }
  for (const f of [-HOOKS, HOOKS]) {
    const foot = on(f, 0, 0)
    s.use(GELCOAT).pipe(foot.clone().add(at(0, -0.1, 0)), foot.clone().add(at(0, 0.09, 0)), 0.3, DOOR, { sides: 24, end: 0.24, capped: true })
    s.use(METAL, 0.3)
    for (const d of [-0.05, 0.05]) s.box(foot.x, foot.y + 0.17, place.z + d, 0.2, 0.3, 0.025, STEEL)
    s.hoop(at(foot.x, foot.y + 0.34, place.z), Z, 0.085, 0.03, STEEL, { segments: 16, sides: 8 })
    s.pipe(at(foot.x, foot.y + 0.24, place.z - 0.09), at(foot.x, foot.y + 0.24, place.z + 0.09), 0.028, BRASS, { sides: 8, capped: true })
  }
}

function towerFittings(s, place) {
  for (const end of [-1, 1]) for (const u of end > 0 ? [-0.42, 0.42] : [0]) glazed(s, place, towerFace(end, 0), [u - 0.32, u + 0.32], [0.44, 0.84], 0.05, 0.05)
  for (const side of [-1, 1]) for (const u of [-0.42, 0.36]) glazed(s, place, towerFace(0, side), [u - 0.3, u + 0.3], [0.44, 0.84], 0.04, 0.05)
  const top = towerAt(0, 1).y + 0.07, spot = (dx, dz, y = 0) => at(TOWER.x + dx, top + y, dz).add(place)
  s.use(METAL, 0.1)
  s.pipe(spot(-0.35, 0), spot(-0.35, 0, 0.55), 0.022, STEEL, { sides: 8 })
  s.pipe(spot(-0.35, 0, 0.55), spot(-0.35, 0, 0.66), 0.045, WHITE, { sides: 12, capped: true, kind: GELCOAT })
  s.pipe(spot(-0.45, 0.3), spot(-0.5, 0.32, 1.1), 0.012, WHITE, { sides: 6, end: 0.005 })
  s.pipe(spot(0.3, 0), spot(0.3, 0, 0.12), 0.025, STEEL, { sides: 8 })
  s.pipe(spot(0.2, 0, 0.2), spot(0.4, 0, 0.18), 0.075, DARK, { sides: 16, end: 0.11, capped: true, tip: WHITE })
  for (const e of [-1, 1]) s.run([spot(-0.15, 0.36 * e, -0.02), spot(-0.15, 0.36 * e, 0.1), spot(0.25, 0.36 * e, 0.1), spot(0.25, 0.36 * e, -0.02)], 0.014, STEEL, { sides: 6 })
}

function sternGear(s, place) {
  const spot = (dx, dy, dz) => at(dx, dy, dz).add(place), centre = -0.99, x = -0.95 * HALF
  s.use(METAL, 0.2)
  s.pipe(spot(x + 0.45, centre, 0), spot(x - 0.12, centre, 0), 0.045, BRASS, { sides: 10, capped: true })
  s.pipe(spot(x - 0.12, centre, 0), spot(x - 0.24, centre, 0), 0.075, BRASS, { sides: 12, end: 0.025, capped: true })
  for (let k = 0; k < 4; k++) {
    const turn = k * Math.PI / 2, blade = (r, swing, dx) => spot(x - 0.06 + dx, centre + r * Math.cos(turn + swing), r * Math.sin(turn + swing))
    s.face(blade(0.05, -0.3, 0.05), blade(0.2, -0.38, 0.07), blade(0.2, 0.38, -0.07), blade(0.05, 0.3, -0.05), BRASS)
    s.face(blade(0.2, -0.38, 0.07), blade(0.285, -0.18, 0.04), blade(0.285, 0.24, -0.04), blade(0.2, 0.38, -0.07), BRASS)
  }
  for (const [r, end] of [[0.35, 0.33], [0.31, 0.305]]) s.pipe(spot(x + 0.08, centre, 0), spot(x - 0.2, centre, 0), r, ORANGE, { sides: 30, end, kind: GELCOAT })
  s.hoop(spot(x + 0.08, centre, 0), X, 0.33, 0.022, ORANGE, { segments: 30, kind: GELCOAT })
  for (const e of [-0.33, 0.33]) s.beam(spot(x - 0.05, centre + 0.12, e), spot(x + 0.25, -0.62, e * 0.7), 0.04, 0.1, ORANGE, { capped: true, kind: GELCOAT })
  s.use(GELCOAT).beam(spot(x - 0.42, centre - 0.3, 0), spot(x - 0.42, centre + 0.34, 0), 0.28, 0.05, ORANGE, { capped: true })
  s.pipe(spot(x - 0.36, centre + 0.3, 0), spot(x - 0.36, -0.42, 0), 0.03, STEEL, { sides: 8, kind: METAL })
  s.box(x - 0.24 + place.x, -0.44 + place.y, place.z, 0.34, 0.05, 0.14, STEEL, METAL)
}

function launchingGear(s, place, side) {
  const spot = (dx, out, high) => at(place.x + dx, MAIN_DECK + high, side * (HALF_WIDE - 0.6 + out)), hang = OUT + 0.6
  for (const end of [-1, 1]) {
    const dx = end * HOOKS * HALF, eye = canopyTop(end * HOOKS, 0).y + place.y - MAIN_DECK + 0.38, block = eye + 0.42
    const sheave = (out, high, r) => {
      s.use(PAINT, 0.5).pipe(spot(dx - 0.05, out, high), spot(dx + 0.05, out, high), r, DARK, { sides: 24, capped: true })
      for (const w of [-0.055, 0.055]) s.hoop(spot(dx + w, out, high), X, r, 0.018, STEEL, { segments: 24, kind: METAL })
      s.pipe(spot(dx - 0.15, out, high), spot(dx + 0.15, out, high), 0.045, STEEL, { sides: 10, capped: true, kind: METAL })
    }
    sheave(hang, 4.62, 0.2)
    sheave(0.5, 5.26, 0.17)
    sheave(-0.75, 0.7, 0.17)
    s.use(PAINT, 0.4)
    for (const w of [-0.09, 0.09]) s.beam(spot(dx + w, hang, 4.45), spot(dx + w, hang, 5.05), 0.42, 0.025, YELLOW, { capped: true })
    for (const w of [-0.07, 0.07]) s.box(place.x + dx + w, MAIN_DECK + block, place.z, 0.03, 0.42, 0.34, YELLOW)
    sheave(hang, block + 0.03, 0.15)
    s.use(METAL, 0.3).hoop(spot(dx, hang, block - 0.28), Z, 0.075, 0.024, STEEL, { segments: 14, sides: 7 })
    s.beam(spot(dx, hang, block - 0.32), spot(dx, hang, eye - 0.03), 0.05, 0.05, STEEL)
    for (const e of [-0.17, 0.17]) s.pipe(spot(dx, hang + e, block + 0.05), spot(dx, hang + e, 4.62), 0.014, 0x4a4a46, { sides: 6 })
    s.tube([spot(dx, hang - 0.05, 4.82), spot(dx, 0.5, 5.44), spot(dx, 0.34, 5.36), spot(dx, -0.92, 0.75)], 0.014, 0x4a4a46, { sides: 6 })
    s.pipe(spot(dx, -0.75, 0.53), spot(end * 0.3, -0.75, 0.9), 0.014, 0x4a4a46, { sides: 6 })
    s.use(PAINT, 0.4)
    for (const high of [1.2, 2.4, 3.6]) for (const w of [-0.15, 0.15]) s.beam(spot(dx + w, -0.5 + high * 0.07, high), spot(dx + w, 0.34, high), 0.09, 0.02, YELLOW, { capped: true })
    for (const out of [-1.1, 0.35]) for (const w of [-0.27, 0.27]) s.pipe(spot(dx + w, out + (out < 0 ? 0.35 : 0), 0.06), spot(dx + w, out + (out < 0 ? 0.35 : 0), 0.12), 0.04, STEEL, { sides: 6, capped: true })
    s.beam(spot(dx, 1.15, 4.1), spot(dx, 1.15, 4.7), 0.07, 0.07, YELLOW)
  }
  s.use(PAINT, 0.5).box(place.x, MAIN_DECK + 0.1, side * (HALF_WIDE - 1.35), 1.9, 0.14, 0.8, YELLOW)
  s.pipe(spot(-0.42, -0.75, 0.72), spot(0.42, -0.75, 0.72), 0.19, 0x4a4541, { sides: 20, kind: METAL })
  for (let k = 0; k < 14; k++) s.hoop(spot(-0.36 + 0.055 * k, -0.75, 0.72), X, 0.2, 0.022, 0x3d3c39, { segments: 18, sides: 5, kind: METAL })
  for (const dx of [-0.45, 0, 0.45]) s.pipe(spot(dx - 0.02, -0.75, 0.72), spot(dx + 0.02, -0.75, 0.72), 0.36, YELLOW, { sides: 26, capped: true })
  s.box(place.x + 0.62, MAIN_DECK + 0.55, side * (HALF_WIDE - 1.35), 0.28, 0.85, 0.6, BLUE)
  s.pipe(spot(0.76, -0.75, 0.72), spot(1.3, -0.75, 0.72), 0.2, BLUE, { sides: 20, capped: true })
  s.box(place.x - 0.62, MAIN_DECK + 0.45, side * (HALF_WIDE - 1.35), 0.12, 0.65, 0.4, YELLOW)
  s.beam(spot(-0.75, -0.75, 0.72), spot(-0.75, -1.2, 1.25), 0.04, 0.04, 0xa3190f)
  const door = DOOR_AT
  for (let k = 0; k < 4; k++) {
    s.box(place.x + door, MAIN_DECK + 0.22 * (k + 1), side * (HALF_WIDE + 0.68 + 0.28 * k), 1.2, 0.04, 0.3, GREY, GRATING)
    s.box(place.x + door, MAIN_DECK + 0.22 * (k + 1), side * (HALF_WIDE + 0.54 + 0.28 * k), 1.2, 0.05, 0.03, YELLOW)
  }
  for (const e of [-0.62, 0.62]) {
    s.beam(at(place.x + door + e, MAIN_DECK, side * (HALF_WIDE + 0.45)), at(place.x + door + e, MAIN_DECK + 0.9, side * (HALF_WIDE + 1.6)), 0.04, 0.2, YELLOW, { capped: true })
    s.beam(at(place.x + door + e, MAIN_DECK, side * (HALF_WIDE + 1.6)), at(place.x + door + e, MAIN_DECK + 0.9, side * (HALF_WIDE + 1.6)), 0.06, 0.06, YELLOW)
    s.run([at(place.x + door + e, MAIN_DECK, side * (HALF_WIDE + 0.45)), at(place.x + door + e, MAIN_DECK + 1, side * (HALF_WIDE + 0.45)), at(place.x + door + e, MAIN_DECK + 1.9, side * (HALF_WIDE + 1.6)), at(place.x + door + e, MAIN_DECK + 0.9, side * (HALF_WIDE + 1.6))], 0.022, YELLOW, { sides: 7, bend: 0.12 })
  }
}

export function fitBoats(fine, signs) {
  each((place, side, n) => {
    const s = fine.near(place.x, place.y, place.z)
    canopyFittings(s, place, signs, n)
    roofFittings(s, place)
    towerFittings(s, place)
    sternGear(s, place)
    launchingGear(s, place, side)
  })
}
