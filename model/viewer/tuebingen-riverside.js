import { KIND } from './tuebingen-facade.js'
import { ROUND_THE_TOWER, crossings, heightAt, stonework } from './tuebingen-land.js'
import { ASPHALT, CONCRETE, DRESSED, IRON, ROUGH } from './tuebingen-mason.js'

const { PI, cos, hypot, max, min, round, sin } = Math
const PAVING = [KIND.ASPHALT, [0.34, 0.315, 0.27]], CANVAS = [KIND.JOINERY, [0.66, 0.63, 0.56]], RED = [KIND.JOINERY, [0.42, 0.03, 0.03]], PLANKS = [KIND.JOINERY, [0.20, 0.13, 0.08]], GLOW = [KIND.JOINERY, [0.62, 0.57, 0.42]]
/** the wall along the river as [x, z, foot, top] at any place along it */
const LINE = stonework.walls[0]
function wallAt(x) {
  const k = max(LINE.findIndex(p => p[0] > x), 1), a = LINE[k - 1], b = LINE[k], u = min(max((x - a[0]) / (b[0] - a[0]), 0), 1)
  return a.map((v, i) => v + (b[i] - v) * u)
}

/** the walk below the houses, from the poet's tower to the stairs at the bridge */
const WALK = { from: 1128, to: 1262, wide: 2.9 }
export const PARAPET = { high: 0.5, thick: 0.5 }
export const alongTheWalk = ([x]) => x >= WALK.from && x <= WALK.to
const walkAt = x => wallAt(x)[3] + 0.05
function walk(mason) {
  const ACROSS = 4, at = (x, j) => { const [, z] = wallAt(x), deep = z + 0.05 - WALK.wide * j / ACROSS; return [x, max(walkAt(x), heightAt(x, deep) + 0.07), deep] }
  for (let x = WALK.from; x < WALK.to; x++) {
    for (let j = 0; j < ACROSS; j++) mason.quad(at(x, j), at(x + 1, j), at(x + 1, j + 1), at(x, j + 1), PAVING, [[x, j / 2], [x + 1, j / 2], [x + 1, (j + 1) / 2], [x, (j + 1) / 2]])
    const [a, b] = [at(x, ACROSS), at(x + 1, ACROSS)]
    mason.bar(a, b, 0.07, DRESSED)
  }
  const [x, z, , top] = wallAt(WALK.to)
  mason.box([x, z + 0.28], [1, 0], [0.12, 0.3], top - 1, top + PARAPET.high + 0.17, DRESSED)
  for (const [from, to] of GARDENS) {
    const line = []
    for (let x = from; x <= to; x += 2) { const [, y, z] = at(x, ACROSS); line.push([x, y, z - 0.12]) }
    mason.railing(line, { high: 0.95, apart: 0.16, span: 2, made: IRON })
  }
}
const GARDENS = [[1150, 1196], [1200, 1220], [1236, 1252]]

/** the clipped hedge that hides the gardens from the walk: [x, z, height] */
export const HEDGES = Array.from({ length: 34 }, (_, k) => { const x = 1237 + 0.22 * k * 2; return [x, wallAt(x)[1] - WALK.wide - 0.75 - 0.35 * (k % 2), 1.55] })

/** the street's surface runs on from the bridge and out over the slope as a terrace in front of the glazed house */
const MAIN = crossings.find(({ main }) => main), HEAD = { z: MAIN.z + MAIN.s * MAIN.total, y: MAIN.deck(1) }, HOUSE_AT = 363.6, STREET = { from: 1280, to: 1296.9 }
const TOWER = { x: ROUND_THE_TOWER.x, z: ROUND_THE_TOWER.z, r: 3.2 }, STAIRS = { inner: 3.28, outer: ROUND_THE_TOWER.r, top: 0.61, steps: 14, turn: 0.071 }, TERRACE_WEST = 1267.06
const OPENING = TOWER.x + STAIRS.outer * cos(STAIRS.top) - 0.05
const pavedAt = (x, z) => max(HEAD.y + 0.38 * min(max((HEAD.z - z) / 7, 0), 1), x > STREET.from - 4 ? heightAt(x, z) + 0.05 : 0)
const southOf = x => x >= STREET.from ? HEAD.z + 0.05 : min(365.56 + (x - TERRACE_WEST) * Math.tan(STAIRS.top), wallAt(x)[1] + 0.42)
function terrace(mason) {
  const ROWS = 10, columns = []
  for (let x = TERRACE_WEST; x < STREET.from - 0.4; x += 0.8) columns.push(x)
  columns.push(STREET.from - 0.001, STREET.from)
  for (let x = STREET.from + 1.3; x < STREET.to; x += 1.3) columns.push(x)
  columns.push(STREET.to)
  const at = (x, j) => { const north = x > 1278.4 ? 361 : HOUSE_AT, z = southOf(x) + (north - southOf(x)) * j / ROWS; return [x, pavedAt(x, z), z] }, flat = p => [p[0], p[2]]
  for (let k = 1; k < columns.length; k++) for (let j = 0; j < ROWS; j++) {
    const corners = [at(columns[k - 1], j), at(columns[k], j), at(columns[k], j + 1), at(columns[k - 1], j + 1)]
    mason.quad(...corners, columns[k] <= STREET.from ? PAVING : ASPHALT, corners.map(flat))
  }
  const edge = columns.filter(x => x < STREET.from).map(x => at(x, 0))
  for (let k = 1; k < edge.length; k++) {
    const [a, b] = [edge[k - 1], edge[k]], low = 4.6, far = k * 0.9
    mason.quad([a[0], low, a[2]], [b[0], low, b[2]], b, a, ROUGH, [[far, low], [far + 0.9, low], [far + 0.9, b[1]], [far, a[1]]])
    if (a[0] >= OPENING) mason.bar([a[0], a[1] + 0.03, a[2] - 0.08], [b[0], b[1] + 0.03, b[2] - 0.08], 0.11, DRESSED)
  }
  const east = Array.from({ length: ROWS + 1 }, (_, j) => at(STREET.to, j))
  for (let j = 0; j < ROWS; j++) mason.quad([east[j][0], 5.5, east[j][2]], [east[j + 1][0], 5.5, east[j + 1][2]], east[j + 1], east[j], CONCRETE)
  const fence = edge.filter(([x]) => x >= OPENING).map(([x, y, z]) => [x, y + 0.12, z - 0.12])
  mason.railing([...fence, [STREET.from + 0.12, HEAD.y + 0.06, HEAD.z - 0.05]])
}

export const belowTheStairs = ([x, z]) => hypot(x - TOWER.x, z - TOWER.z) < STAIRS.outer
/** the stairs that wind down round the foot of the white tower, and the landing that leads from them to the walk */
function stairs(mason) {
  const { inner, outer, top, steps, turn } = STAIRS, high = pavedAt(1268, 366), foot = walkAt(WALK.to) + 0.05, rise = (high - foot) / steps, DEEP_DOWN = -2.2
  const at = (a, r, y) => [TOWER.x + r * cos(a), y, TOWER.z + r * sin(a)], carry = (a, b, y0, y1) => mason.quad(at(b, outer, DEEP_DOWN), at(a, outer, DEEP_DOWN), at(a, outer, y0), at(b, outer, y1), ROUGH, [[b * outer, DEEP_DOWN], [a * outer, DEEP_DOWN], [a * outer, y0], [b * outer, y1]].map(([u, v]) => [-u, v]))
  const slab = (a, b, y0, y1, made) => mason.quad(at(b, outer, y1), at(a, outer, y0), at(a, inner - 0.2, y0), at(b, inner - 0.2, y1), made, [[0, 0], [outer * (b - a), 0], [inner * (b - a), 1.7], [0, 1.7]])
  const riser = (a, low, y) => mason.quad(at(a, inner - 0.2, low), at(a, outer, low), at(a, outer, y), at(a, inner - 0.2, y), DRESSED, [[0, low], [1.7, low], [1.7, y], [0, y]])
  riser(top, high - rise, high)
  for (let k = 1; k < steps; k++) {
    const a = top + (k - 1) * turn, b = a + turn, y = high - k * rise
    slab(a, b, y, y, DRESSED)
    carry(a, b, y, y)
    riser(b, y - rise, y)
  }
  const from = top + (steps - 1) * turn, LANDING = 2.72, PARTS = 10, level = a => walkAt(min(TOWER.x + outer * cos(a), WALK.to)) + 0.05 - 0.02 * (a - from)
  const turns = Array.from({ length: PARTS + 1 }, (_, k) => from + (LANDING - from) * k / PARTS)
  for (let k = 0; k < PARTS; k++) { slab(turns[k], turns[k + 1], level(turns[k]), level(turns[k + 1]), PAVING); carry(turns[k], turns[k + 1], level(turns[k]), level(turns[k + 1])) }
  const climb = r => Array.from({ length: 8 }, (_, k) => at(top + (from - top) * k / 7, r, high + (foot - high) * k / 7 + 0.06))
  const reaches = turns.slice(1).filter(a => { const [x, , z] = at(a, outer, 0); return z > wallAt(x)[1] + 0.3 })
  mason.railing([...climb(outer - 0.08), ...reaches.map(a => at(a, outer - 0.08, level(a) + 0.04))])
  mason.railing(climb(inner + 0.07), { apart: 9 })
  const [x, , z] = at(1.95, TOWER.r + 0.62, 0), arm = 11.0
  mason.bar(at(1.95, TOWER.r - 0.05, arm), at(1.95, TOWER.r + 0.62, arm), 0.018, IRON)
  mason.bar(at(1.95, TOWER.r - 0.05, arm - 0.4), at(1.95, TOWER.r + 0.4, arm - 0.02), 0.012, IRON)
  mason.turned([x, z], arm - 0.75, [[0, 0], [0.09, 0.02], [0.17, 0.46], [0.21, 0.47], [0.06, 0.64], [0.02, 0.76], [0, 0.78]], 6, j => j === 2 ? GLOW : IRON)
}

function parasol(mason, [x, y, z], r, cloth) {
  mason.turned([x, z], y, [[0.28, 0], [0.28, 0.07], [0.03, 0.09], [0.025, 2.9], [0, 2.92]], 12, IRON)
  mason.turned([x, z], y, [[0, 2.82], [r, 2.32]], 8, cloth)
  mason.turned([x, z], y, [[r, 2.18], [r, 2.34], [0.05, 2.86], [0, 2.87]], 8, cloth)
  mason.turned([x, z], y, [[r - 0.01, 2.34], [r - 0.01, 2.18]], 8, cloth)
}
function table(mason, [x, y, z], turn) {
  mason.turned([x, z], y, [[0.2, 0], [0.2, 0.02], [0.025, 0.04], [0.025, 0.71], [0.34, 0.715], [0.35, 0.745], [0, 0.746]], 18, j => j > 3 ? CANVAS : IRON)
  for (const a of [turn, turn + PI * 0.9]) {
    const way = [cos(a), sin(a)], at = (out, side) => [x + way[0] * out - way[1] * side, z + way[1] * out + way[0] * side]
    mason.box(at(0.68, 0), way, [0.2, 0.2], y + 0.43, y + 0.455, PLANKS)
    for (const up of [0.62, 0.74, 0.86]) mason.box(at(0.9, 0), way, [0.01, 0.2], y + up, y + up + 0.07, PLANKS)
    for (const side of [-0.19, 0.19]) { mason.picket(at(0.5, side), y, y + 0.43, 0.011, IRON); mason.picket(at(0.88, side), y, y + 0.93, 0.011, IRON) }
  }
}
function cafe(mason) {
  const on = (x, z) => [x, pavedAt(x, z), z]
  for (const [x, z] of [[1271.6, 366.2], [1275.1, 366.6], [1278.3, 367.2]]) parasol(mason, on(x, z), 1.45, CANVAS)
  for (const [x, z, turn] of [[1270.6, 365.5, 0.4], [1272.6, 366.9, 1.9], [1274.1, 365.6, 2.6], [1276.1, 367.4, 0.9], [1277.3, 366.0, 1.4], [1279.0, 368.6, 2.2], [1275.6, 369.2, 0.2]]) table(mason, on(x, z), turn)
}

/** the garden café in front of the pink houses: a deck under red parasols, and stairs up to the door beside it */
const DECK = { x: [1221.5, 1231], z: [353.9, 357.4], y: 5.2 }, DOOR_STEP = { x: [1234.2, 1236.4], z: [354.6, 356], y: 7.1 }
function gardenCafe(mason) {
  const { x: [x0, x1], z: [z0, z1], y } = DECK, middle = (a, b) => (a + b) / 2, half = (a, b) => (b - a) / 2
  const block = ([a, b], [c, d], low, high, made) => mason.box([middle(a, b), middle(c, d)], [1, 0], [half(a, b), half(c, d)], low, high, made)
  block([x0, x1], [z0, z1], 3.2, y - 0.12, ROUGH)
  const boards = round((z1 - z0) / 0.16)
  for (let k = 0; k < boards; k++) block([x0 - 0.05, x1 + 0.05], [z0 + k * 0.16, z0 + k * 0.16 + 0.15], y - 0.12, y, PLANKS)
  const climbs = 7, gap = [1222.2, 1223.8], rise = (y - 4.0) / climbs
  for (let k = 1; k < climbs; k++) block(gap, [z1 + 0.28 * (k - 1), z1 + 0.28 * k], 3.3, y - k * rise, DRESSED)
  mason.railing([[x0, y, z0], [x0, y, z1 - 0.05], [gap[0], y, z1 - 0.05]], { made: IRON })
  mason.railing([[gap[1], y, z1 - 0.05], [x1, y, z1 - 0.05], [x1, y, DOOR_STEP.z[1] + 0.05]], { made: IRON })
  const { x: [a, b], z: [c, d], y: door } = DOOR_STEP, steps = 11, tread = (a - x1) / steps
  for (let k = 0; k < steps; k++) block([x1 + k * tread, x1 + (k + 1.12) * tread], [c, d], y + (k + 1) * (door - y) / (steps + 1) - 0.05, y + (k + 1) * (door - y) / (steps + 1), IRON)
  for (const z of [c + 0.03, d - 0.03]) mason.bar([x1, y - 0.05, z], [a, door - 0.2, z], 0.05, IRON)
  block([a, b], [c, d], door - 0.12, door, IRON)
  for (const x of [a + 0.06, b - 0.06]) mason.picket([x, d - 0.08], 3.6, door - 0.1, 0.05, IRON)
  mason.railing([[x1 + 0.1, y + 0.1, d - 0.03], [a, door, d - 0.03], [b - 0.03, door, d - 0.03], [b - 0.03, door, c]], { made: IRON })
  for (const x of [1224.6, 1228.4]) parasol(mason, [x, y, 355.7], 1.6, RED)
  for (const [x, z, turn] of [[1223.3, 355.1, 0.5], [1226.0, 356.4, 2.1], [1227.0, 354.9, 1.2], [1229.8, 356.3, 2.7]]) table(mason, [x, y, z], turn)
}

/** the railing round the roof of the low block beside the tower */
function roofTerrace(mason) {
  const y = 13.02, line = [[1261.45, 356.5], [1261.15, 359.75], [1260.3, 360.7], [1252.85, 360.65], [1253.3, 355.4]].map(([x, z]) => [x, y, z])
  for (let k = 1; k < line.length; k++) mason.bar([line[k - 1][0], y + 0.04, line[k - 1][2]], [line[k][0], y + 0.04, line[k][2]], 0.1, DRESSED)
  mason.railing(line.map(([x, , z]) => [x, y + 0.1, z]), { high: 0.95, made: IRON })
  table(mason, [1258.9, y, 358.4], 0.7)
}

/** whether something was built at a place where the survey shows bare ground */
export function builtUpon(x, z) {
  const [, face] = wallAt(x), inside = ([a, b], [c, d], room) => x > a - room && x < b + room && z > c - room && z < d + room
  return (x > WALK.from - 1 && x < 1282 && z > face - WALK.wide - 1 && z < face + 1.5) || inside(DECK.x, DECK.z, 1.2) || inside(DOOR_STEP.x, DOOR_STEP.z, 1.2) || inside([1266, 1297], [361, 371], 0.5) || hypot(x - TOWER.x, z - TOWER.z) < STAIRS.outer + 1
}
export function riverside(mason) {
  walk(mason)
  terrace(mason)
  stairs(mason)
  cafe(mason)
  gardenCafe(mason)
  roofTerrace(mason)
}
