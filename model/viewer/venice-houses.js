import * as THREE from 'three'
import { BRICK, COURSED, METAL, PLASTER, Pile, STONE, TILES } from './masonry.js'
import { openings } from './venice-parts.js'
import { QUAY, chance, plan } from './venice-land.js'
import { HOUSES, TREES } from './venice-sight.js'

const WATER = 0, QUAYSIDE = 1, LANE = 2, PARTY = 3
const BASE = 0.55, FOOT = -2.7, SLOPE = 0.40, EAVES = 0.42
const LIMEWASH = [[0.44, 0.125, 0.062], [0.50, 0.17, 0.085], [0.62, 0.32, 0.115], [0.66, 0.40, 0.17], [0.60, 0.34, 0.24], [0.58, 0.25, 0.10], [0.66, 0.53, 0.34], [0.62, 0.44, 0.27], [0.55, 0.30, 0.20], [0.60, 0.55, 0.45], [0.48, 0.21, 0.12], [0.67, 0.45, 0.22]]
const PAINTS = [[0.016, 0.044, 0.028], [0.014, 0.034, 0.022], [0.026, 0.056, 0.038], [0.050, 0.026, 0.015], [0.038, 0.020, 0.013], [0.022, 0.038, 0.050], [0.090, 0.082, 0.064]]
const matrix = new THREE.Matrix4(), turn = new THREE.Matrix4()

/** what hangs on one side of a house, to be drawn together when that side can be seen */
class Fittings {
  constructor(whose, x, y, z, nx, nz, round) { Object.assign(this, { whose, x, y, z, nx, nz, round, parts: {} }) }
  add(name, x, y, z, paint = null, tall = 1, nx = this.nx, nz = this.nz) {
    const part = this.parts[name] ??= { places: [], paints: [] }
    matrix.set(nz, 0, nx, x, 0, tall, 0, y, -nx, 0, nz, z, 0, 0, 0, 1)
    part.places.push(...matrix.elements)
    part.paints.push(...paint ?? [1, 1, 1], paint ? 0.45 : 1)
  }
}

function clip(points, side) {
  const kept = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length], a = side(p), b = side(q)
    if (a >= 0) kept.push(p)
    if (a >= 0 !== b >= 0) kept.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)])
  })
  return kept
}

/** Tiled slopes rising from every free side to where they meet; sides shared with a neighbour end in a gable. */
function roof(pile, fine, corners, edges, high, seed, walls) {
  const many = corners.length, lines = corners.map((p, i) => ({ p, n: [edges[i][2], edges[i][3]], shared: edges[i][0] === PARTY && edges[i][1] > 0 })), open = lines.filter(line => !line.shared), sloping = open.length > 1 ? open : lines
  const within = ({ p, n }, [x, z]) => (p[0] - x) * n[0] + (p[1] - z) * n[1], far = corners.map(p => [p[0], p[1]])
  const middle = [corners.reduce((s, p) => s + p[0], 0) / many, corners.reduce((s, p) => s + p[1], 0) / many]
  let plate = far.map(([x, z]) => [middle[0] + (x - middle[0]) * 3, middle[1] + (z - middle[1]) * 3])
  for (const line of lines) plate = clip(plate, q => within(line, q) + (sloping.includes(line) ? EAVES : 0.02))
  const heightAt = q => high + SLOPE * Math.min(...sloping.map(line => within(line, q)))
  for (const line of sloping) {
    let face = plate
    for (const other of sloping) if (other !== line) face = clip(face, q => within(other, q) - within(line, q) + 1e-6)
    if (face.length < 3) continue
    const [nx, nz] = line.n, rx = nz, rz = -nx, places = face.map(q => [q[0], high + SLOPE * within(line, q), q[1]]), marks = face.map(q => [q[0] * rx + q[1] * rz, within(line, q) * Math.hypot(1, SLOPE)])
    let area = 0
    marks.forEach(([u, v], i) => { const [s, t] = marks[(i + 1) % marks.length]; area += u * t - s * v })
    if (area < 0) { places.reverse(); marks.reverse() }
    pile.of(TILES, [1, 1, 1], seed).face(places, marks)
    const eave = face.map((q, i) => [q, face[(i + 1) % face.length]]).find(([a, b]) => within(line, a) < -EAVES + 0.01 && within(line, b) < -EAVES + 0.01)
    if (!eave) continue
    const [a, b] = eave[0][0] * rx + eave[0][1] * rz < eave[1][0] * rx + eave[1][1] * rz ? eave : [eave[1], eave[0]], y = high - SLOPE * EAVES, put = ([x, z], off, up) => [x + nx * off, y + up, z + nz * off]
    pile.of(TILES, [0.8, 0.8, 0.8], seed).face([put(a, 0.03, -0.07), put(b, 0.03, -0.07), put(b, 0.03, 0.05), put(a, 0.03, 0.05)])
    pile.of(BRICK, [0.55, 0.45, 0.40], seed).face([put(a, -EAVES, -0.10), put(b, -EAVES, -0.10), put(b, 0.03, -0.07), put(a, 0.03, -0.07)])
    pile.of(METAL, [0.15, 0.085, 0.055])
    pile.face([put(a, 0.02, -0.10), put(b, 0.02, -0.10), put(b, 0.15, -0.02), put(a, 0.15, -0.02)]).face([put(b, 0.02, -0.02), put(a, 0.02, -0.02), put(a, 0.15, -0.02), put(b, 0.15, -0.02)])
  }
  sloping.forEach((line, i) => {
    let face = plate
    for (const other of sloping) if (other !== line) face = clip(face, q => within(other, q) - within(line, q) + 1e-6)
    for (const other of sloping.slice(i + 1)) {
      const met = face.filter(q => Math.abs(within(other, q) - within(line, q)) < 0.01)
      if (met.length < 2) continue
      const [a, b] = [met[0], met[met.length - 1]]
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3) fine.of(TILES, [0.86, 0.80, 0.76], seed).bar([a[0], heightAt(a) + 0.01, a[1]], [b[0], heightAt(b) + 0.01, b[1]], 0.10, 8)
    }
  })
  corners.forEach((p, i) => {
    if (sloping.includes(lines[i])) return
    const q = corners[(i + 1) % many], [nx, nz] = lines[i].n, steps = 8, forward = (q[0] - p[0]) * nz - (q[1] - p[1]) * nx > 0, [a, b] = forward ? [p, q] : [q, p]
    walls()
    for (let k = 0; k < steps; k++) {
      const s = k / steps, t = (k + 1) / steps, u = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s], v = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], long = Math.hypot(b[0] - a[0], b[1] - a[1])
      pile.face([[u[0], high - 0.05, u[1]], [v[0], high - 0.05, v[1]], [v[0], heightAt(v), v[1]], [u[0], heightAt(u), u[1]]], [[s * long, high - 0.05], [t * long, high - 0.05], [t * long, heightAt(v)], [s * long, heightAt(u)]])
    }
  })
  return heightAt
}

function side(pile, fine, house, look, p, q, [kind, , nx, nz], fittings, plaster) {
  const forward = (q[0] - p[0]) * nz - (q[1] - p[1]) * nx > 0, [a, b] = forward ? [p, q] : [q, p], long = Math.hypot(b[0] - a[0], b[1] - a[1]), rx = nz, rz = -nx, { random } = look
  const at = (u, y, out = 0) => [a[0] + rx * u + nx * out, y, a[1] + rz * u + nz * out], foot = kind === WATER ? FOOT : QUAY - 0.25, high = house.h
  const wall = (u0, u1, y0, y1) => { if (u1 - u0 > 0.01 && y1 - y0 > 0.01) pile.face([at(u0, y0), at(u1, y0), at(u1, y1), at(u0, y1)], [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]) }
  plaster()
  if (kind === PARTY || long < 2.4) {
    wall(0, long, FOOT, high)
    return
  }
  const into = pile, facing = kind !== LANE, palace = house.p && facing, holes = [], block = (u0, y0, z0, u1, y1, z1, pile = into) => {
    const own = new Pile()
    Object.assign(own, { whose: pile.whose, mark: pile.mark, kind: pile.kind, colour: pile.colour, seed: pile.seed, decay: pile.decay })
    own.box(u0, y0, z0, u1, y1, z1, { back: false })
    const first = pile.position.length / 3
    for (let k = 0; k < own.position.length; k += 3) {
      pile.position.push(...at(own.position[k], own.position[k + 1], own.position[k + 2]))
      const [n0, n1, n2] = own.normal.slice(k, k + 3)
      pile.normal.push(rx * n0 + nx * n2, n1, rz * n0 + nz * n2)
    }
    for (const name of ['uv', 'made', 'tint']) for (const v of own[name]) pile[name].push(v)
    for (const i of own.index) pile.index.push(first + i)
  }
  const place = (name, u, y, paint, tall, out = 0) => { const [x, h, z] = at(u, y, out); fittings.add(name, x, h, z, paint, tall) }
  const bays = Math.max(Math.round((long - 0.5) / look.pitch), 1), pitch = (long - 0.5) / bays, centre = k => 0.25 + (k + 0.5) * pitch
  const doorBay = palace ? Math.floor(bays / 2) : Math.floor(random() * bays)
  let y = BASE
  house.l.forEach((storey, floor) => {
    const top = y + storey, row = [], attic = floor === house.l.length - 1 && !palace
    const open = (name, u, foot_) => {
      const { w, h, rim, hole } = openings[name], clear = w / 2 + rim + 0.10
      if (u < clear || u > long - clear || foot_ + h + rim * 1.9 > (floor === house.l.length - 1 ? high : top) - 0.05 || row.some(other => Math.abs(other.u - u) < (other.w + w) / 2 + 0.22)) return false
      row.push({ u, w: w + 2 * rim, foot: foot_, hole })
      place(name, u, foot_, name === 'gate' || name === 'door' ? look.doorPaint : null)
      return true
    }
    if (!floor) {
      const way = kind === WATER ? 'gate' : 'door', sill = kind === WATER ? BASE : QUAY + 0.12
      if (facing || random() < 0.4) open(way, centre(doorBay), sill)
      for (let k = 0; k < bays; k++) if (k !== doorBay && random() < (facing ? 0.72 : 0.3)) open(palace && random() < 0.4 ? 'tall' : 'barred', centre(k), BASE + 1.75)
      const bare = u => u > 0.4 && u < long - 0.4 && row.every(other => Math.abs(other.u - u) > other.w / 2 + 0.32)
      if (facing) for (let k = 0; k < bays; k++) {
        const u = 0.25 + k * pitch + 0.3 * (random() - 0.5)
        if (random() < 0.4 && bare(u)) place('vent', u, (kind === WATER ? BASE : QUAY) + 0.55 + 0.5 * random())
      }
      if (kind !== WATER) { const u = centre(doorBay) + (random() < 0.5 ? -1.05 : 1.05); if (random() < 0.7 && bare(u)) place('meter', u, QUAY + 1.35) }
      if (kind === QUAYSIDE && long > 7 && random() < 0.30) place('lamp', long * (0.2 + 0.6 * random()), QUAY, null, 1, 0.42)
      if (kind === QUAYSIDE && random() < 0.35) place('lantern', centre(doorBay) + 1.15 > long - 0.3 ? centre(doorBay) - 1.15 : centre(doorBay) + 1.15, QUAY + 2.75)
    } else {
      const noble = palace && floor < house.l.length - 1, upper = attic ? 'low' : noble ? look.noble : look.window, foot_ = y + (attic ? 0.65 : 0.88), shutterable = `${upper}Open`
      if (noble) {
        const many = Math.min(look.lights, Math.floor((long - 3.4) / 1.42)), mid = centre(doorBay), group = []
        for (let k = 0; k < many; k++) { const u = mid + (k - (many - 1) / 2) * 1.42; if (open(upper, u, foot_)) group.push(u) }
        for (const u of group) place('balcony', u, foot_ - 0.10)
      }
      for (let k = 0; k < bays; k++) {
        if (random() < (facing ? 0.05 : 0.5)) continue
        const u = centre(k) + (random() - 0.5) * look.askew
        if (!open(upper, u, foot_)) continue
        const { w } = openings[upper], near = row.some(other => other.u !== u && Math.abs(other.u - u) < w * 2 + 0.75) || u < w + 0.55 || u > long - w - 0.55, state = random()
        if (upper !== 'gothic' && look.shuttered && random() < 0.9) place(state < 0.24 || near ? near && state > 0.4 ? shutterable.replace('Open', 'Ajar') : `${upper}Shut` : state < 0.36 ? `${upper}Ajar` : shutterable, u, foot_, look.paint)
        if (facing && !attic && !noble && random() < look.balconies) place('balcony', u, foot_ - 0.10)
        else if (facing && random() < look.green) place(`flowers${Math.floor(random() * 3)}`, u, foot_ - 0.02, null, 1, 0.13)
      }
    }
    if (floor && facing && look.tied) for (let k = 0; k <= bays; k++) { const u = Math.min(Math.max(0.25 + k * pitch, 0.35), long - 0.35); if (row.every(other => Math.abs(other.u - u) > other.w / 2 + 0.1)) place('anchor', u, y + 0.42) }
    if (floor === 1 && !palace && long > 6.6 && random() < (kind === WATER ? 0.16 : 0.10)) place(`washing${Math.floor(random() * 3)}`, long / 2, y + 0.72, null, 1, 0.62)
    row.sort((p_, q_) => p_.u - q_.u)
    const low = floor ? y : foot, up = floor === house.l.length - 1 ? high : top
    let from = 0
    plaster()
    row.forEach((hole, k) => {
      const to = k + 1 < row.length ? (hole.u + hole.w / 2 + row[k + 1].u - row[k + 1].w / 2) / 2 : long, contour = [[from, low], [to, low], [to, up], [from, up]], cut = hole.hole.map(([u, v]) => [hole.u + u, hole.foot + v]), points = [...contour, ...cut]
      const flat = list => list.map(([u, v]) => new THREE.Vector2(u, v)), first = points.map(([u, v]) => pile.point(at(u, v), [nx, 0, nz], u, v))
      for (const [i, j, l] of THREE.ShapeUtils.triangulateShape(flat(contour), [flat(cut)])) {
        const [p0, p1, p2] = [points[i], points[j], points[l]], left = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1]) > 0
        pile.index.push(first[i], ...left ? [first[j], first[l]] : [first[l], first[j]])
      }
      from = to
    })
    if (!row.length) wall(0, long, low, up)
    if (!floor && kind === WATER) {
      pile.of(STONE, [0.72, 0.70, 0.64], look.seed)
      pile.mark = COURSED
      const gates = row.filter(hole => hole.w > 2), edges = [0, ...gates.flatMap(g => [g.u - g.w / 2 + 0.02, g.u + g.w / 2 - 0.02]), long]
      for (let k = 0; k < edges.length; k += 2) block(edges[k], FOOT, 0, edges[k + 1], look.plinth, 0.045)
      if (gates.length) block(gates[0].u - 1.3, FOOT, 0, gates[0].u + 1.3, BASE - 0.02, 0.045)
      pile.mark = 0
    }
    if (floor && (palace || look.banded && floor === 1)) {
      pile.of(STONE, [0.88, 0.87, 0.82], look.seed)
      pile.mark = COURSED
      block(0, y - 0.09, 0, long, y + 0.045, 0.060)
      block(0, y + 0.045, 0, long, y + 0.09, 0.095)
      pile.mark = 0
    }
    y = top
  })
  if (palace) {
    pile.of(STONE, [0.88, 0.87, 0.82], look.seed)
    for (let v = 1.0, k = 0; v < high - 0.6; v += 0.42, k++) for (const end of [0, 1]) { const w = k % 2 ? 0.52 : 0.34; block(end ? long - w : 0, v, 0, end ? long : w, v + 0.405, 0.035) }
  }
  if (kind !== PARTY && fittings.eaves) { const many = Math.ceil(long + 0.6); for (let k = 0; k < many; k++) place('tiles', -0.3 + (k + 0.5) * (long + 0.6) / many, high - SLOPE * EAVES - 0.01, null, 1, EAVES - 0.07) }
  pile.of(look.stoneEaves ? STONE : BRICK, look.stoneEaves ? [0.82, 0.80, 0.74] : [0.85, 0.72, 0.62], look.seed)
  pile.mark = look.stoneEaves ? COURSED : 0
  block(0, high - 0.34, 0, long, high - 0.24, 0.07)
  if (facing) {
    fine.of(pile.kind, pile.colour, pile.seed)
    for (let u = 0.12; u < long - 0.12; u += 0.31) block(u, high - 0.24, 0, u + 0.14, high - 0.10, 0.24, fine)
  }
  block(0, high - 0.11, 0, long, high - 0.02, 0.27)
  pile.mark = 0
  if (facing && random() < 0.65) place('pipe', random() < 0.5 ? 0.16 : long - 0.16, kind === WATER ? 0.75 : QUAY, null, high - (kind === WATER ? 0.95 : QUAY + 0.2))
}

/** Adds all the houses to the town, and lists what hangs on every side of them. */
/** what each house is made of and how it is painted, in the order of the plan */
export const LOOKS = []
export function buildHouses(town) {
  const fittings = []
  plan.houses.forEach((house, k) => {
    const random = chance(house.s), corners = Array.from({ length: house.r.length / 2 }, (_, i) => [house.r[2 * i], house.r[2 * i + 1]]), { base: pile, fine } = town.at(corners[0][0], corners[0][1]), seed = Math.floor(random() * 255) / 255
    pile.whose = fine.whose = HOUSES[k]
    const bare = random() < (house.p ? 0.06 : 0.13), hue = LIMEWASH[Math.floor(random() * LIMEWASH.length)].map(v => v * (0.85 + 0.25 * random())), decay = 0.12 + 0.75 * random() ** 1.6, paint = () => PAINTS[Math.floor(random() * PAINTS.length)].map(v => v * (0.8 + 0.6 * random()))
    const look = {
      random, seed, pitch: 2.35 + 0.75 * random(), askew: random() < 0.3 ? 0.35 : 0.05, window: random() < 0.72 ? 'tall' : random() < 0.6 ? 'arched' : 'gothic', noble: random() < 0.68 ? 'gothic' : 'arched', lights: 3 + Math.floor(3 * random()), paint: paint(), doorPaint: paint(),
      shuttered: random() < 0.88, balconies: random() < 0.25 ? 0.22 : 0.02, green: random() < 0.42 ? 0.42 : 0.03, plinth: 0.30 + 0.75 * random(), banded: random() < 0.3, tied: random() < 0.4, stoneEaves: house.p || random() < 0.45,
    }
    LOOKS[k] = { hue, bare, paint: look.paint, seed, decay, stone: Boolean(look.stoneEaves) }
    const plaster = () => bare ? pile.of(BRICK, [0.95, 0.86, 0.80], seed, decay) : pile.of(PLASTER, hue, seed, decay)
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % corners.length], edge = house.e[i], round = Math.hypot(q[0] - p[0], q[1] - p[1]) / 2
      const own = new Fittings(HOUSES[k], (p[0] + q[0]) / 2, house.h / 2, (p[1] + q[1]) / 2, edge[2], edge[3], round)
      own.eaves = edge[0] !== LANE
      side(pile, fine, house, look, p, q, edge, own, plaster)
      if (Object.keys(own.parts).length) fittings.push(own)
    })
    const heightAt = roof(pile, fine, corners, house.e, house.h, seed, plaster), over = new Fittings(HOUSES[k], corners.reduce((s, p) => s + p[0], 0) / corners.length, house.h + 1, corners.reduce((s, p) => s + p[1], 0) / corners.length, 0, 0, 7)
    const spot = share => { const i = Math.floor(random() * corners.length), [x, z] = corners[i]; return [over.x + (x - over.x) * share, over.z + (z - over.z) * share] }
    const face = house.e.find(edge => edge[0] < 3) ?? house.e[0]
    for (let k = 0; k < 1 + Math.floor(1.7 * random()); k++) { const [x, z] = spot(0.35 + 0.4 * random()); over.add(`chimney${Math.floor(random() * 3)}`, x, heightAt([x, z]) + 0.5 * random(), z, null, 1, face[2], face[3]) }
    if (random() < 0.45) { const [x, z] = spot(0.3 * random()), a = 6.283 * random(); over.add('aerial', x, heightAt([x, z]), z, null, 1, Math.cos(a), Math.sin(a)) }
    if (random() < 0.09) over.add('altana', over.x, heightAt([over.x, over.z]) + 0.55, over.z, [0.55, 0.45, 0.36], 1, face[2], face[3])
    fittings.push(over)
    pile.whose = fine.whose = 0
  })
  for (let k = 0; k < plan.gardens.length; k += 2) {
    const [x, z] = plan.gardens.slice(k, k + 2), own = new Fittings(TREES[k / 2], x, QUAY + 4, z, 0, 0, 4), a = k * 2.4
    own.add(`tree${(k / 2) % 3}`, x, QUAY, z, null, 1, Math.cos(a), Math.sin(a))
    fittings.push(own)
  }
  return fittings
}
