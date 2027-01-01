import * as THREE from 'three'
import { KIND, shadowOfFacade } from './tuebingen-facade.js'
import { crossings, stonework } from './tuebingen-land.js'
import { ASPHALT, CONCRETE, DRESSED, IRON, Mason, ROUGH } from './tuebingen-mason.js'
import { PARAPET, alongTheWalk, belowTheStairs, riverside } from './tuebingen-riverside.js'

const THICK = 2.3, COPING = 0.16, SUNK = -2.2

function wall(mason, line) {
  let gone = 0
  for (let k = 0; k < line.length - 1; k++) {
    const walk = alongTheWalk(line[k]) && alongTheWalk(line[k + 1]), raised = p => walk ? PARAPET.high : belowTheStairs(p) ? -0.4 : 0, thick = walk ? PARAPET.thick : THICK
    const [x0, z0, f0, t0, x1, z1, f1, t1] = [line[k], line[k + 1]].flatMap(p => [p[0], p[1], p[2], p[3] + raised(p)]), long = Math.hypot(x1 - x0, z1 - z0), uvs = (y0, y1, y2, y3) => [[gone, y0], [gone + long, y1], [gone + long, y2], [gone, y3]], lean = 0.10
    const front = (x, z, y, t) => [x, y, z + 0.5 + lean * (t - y)], back = (x, z, y) => [x, y, z + 0.5 - thick]
    mason.quad(front(x0, z0, f0 - 1, t0), front(x1, z1, f1 - 1, t1), front(x1, z1, t1, t1), front(x0, z0, t0, t0), ROUGH, uvs(f0 - 1, f1 - 1, t1, t0))
    const o = 0.07, lip = (x, z, y) => [x, y, z + 0.5 + o]
    mason.quad(lip(x0, z0, t0), lip(x1, z1, t1), lip(x1, z1, t1 + COPING), lip(x0, z0, t0 + COPING), DRESSED, uvs(0, 0, COPING, COPING))
    mason.quad(lip(x0, z0, t0 + COPING), lip(x1, z1, t1 + COPING), back(x1, z1, t1 + COPING), back(x0, z0, t0 + COPING), DRESSED, uvs(0, 0, thick, thick))
    mason.quad(back(x1, z1, t1 - 1), back(x0, z0, t0 - 1), back(x0, z0, t0 + COPING), back(x1, z1, t1 + COPING), ROUGH, [[gone + long, t1 - 1], [gone, t0 - 1], [gone, t0 + COPING], [gone + long, t1 + COPING]])
    gone += long
  }
}

/** the battlemented wall that holds the Österberg back from Mühlstraße: where its face stands and how high it reaches, from the town towards the bridge */
const ARCADE = [[1290.7, 298, 22.3], [1290.8, 300, 22.5], [1292.2, 305, 22.5], [1293.1, 310, 23], [1294.3, 315, 23], [1294.8, 320, 22.5], [1295, 325, 21.5], [1295, 331, 18]], BAY = 6.6, NICHE = { half: 2.15, deep: 0.8 }, FORWARD = 1.9
/** whether a place is taken up by that wall */
export const walledUp = (x, z) => ARCADE.some(([u, v]) => Math.abs(v - z) < 3 && x > u - FORWARD - 1.5 && x < u + 1.5)
function arcade(mason) {
  const gone = [0]
  for (let k = 1; k < ARCADE.length; k++) gone.push(gone[k - 1] + Math.hypot(ARCADE[k][0] - ARCADE[k - 1][0], ARCADE[k][1] - ARCADE[k - 1][1]))
  const total = gone.at(-1), bays = Math.round(total / BAY), bay = total / bays, FINE = 14
  const on = along => {
    const k = Math.max(gone.findIndex(far => far >= along - 1e-6), 1), [x0, z0, t0] = ARCADE[k - 1], [x1, z1, t1] = ARCADE[k], long = gone[k] - gone[k - 1], u = (along - gone[k - 1]) / long
    return { x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, top: t0 + (t1 - t0) * u, c: (x1 - x0) / long, s: (z1 - z0) / long }
  }
  const at = (along, y, deep) => { const { x, z, c, s } = on(along); return [x + (deep - FORWARD) * s, y, z - (deep - FORWARD) * c] }
  const face = (a, b, lowA, lowB, highA, highB, deep = 0) => mason.quad(at(a, lowA, deep), at(b, lowB, deep), at(b, highB, deep), at(a, highA, deep), ROUGH, [[a, lowA], [b, lowB], [b, highB], [a, highA]])
  const level = along => on(along).top, FOOT = 7
  for (let k = 0; k < bays; k++) {
    const middle = (k + 0.5) * bay, { half, deep } = NICHE, a = middle - half, b = middle + half, crown = Math.min(level(a), level(b), level(middle)) - 1.9, spring = crown - half
    for (const [from, to] of [[k * bay, a], [b, (k + 1) * bay]]) for (let j = 0; j < 2; j++) { const u = from + (to - from) * j / 2, v = from + (to - from) * (j + 1) / 2; face(u, v, FOOT, FOOT, level(u), level(v)) }
    mason.quad(at(a, FOOT, 0), at(a, FOOT, deep), at(a, spring, deep), at(a, spring, 0), ROUGH, [[0, FOOT], [deep, FOOT], [deep, spring], [0, spring]])
    mason.quad(at(b, FOOT, deep), at(b, FOOT, 0), at(b, spring, 0), at(b, spring, deep), ROUGH, [[0, FOOT], [deep, FOOT], [deep, spring], [0, spring]])
    for (let j = 0; j < FINE; j++) {
      const [p, q] = [j, j + 1].map(n => { const turn = Math.PI * (1 - n / FINE); return [middle + half * Math.cos(turn), spring + half * Math.sin(turn)] })
      face(p[0], q[0], p[1], q[1], level(p[0]), level(q[0]))
      face(p[0], q[0], FOOT, FOOT, p[1], q[1], deep)
      mason.quad(at(p[0], p[1], deep), at(q[0], q[1], deep), at(q[0], q[1], 0), at(p[0], p[1], 0), DRESSED, [[0, deep], [0.35, deep], [0.35, 0], [0, 0]])
    }
  }
  for (let k = 0; k <= bays; k++) {
    const along = Math.min(Math.max(k * bay, 0.5), total - 0.5), { c, s, top } = on(along), [x, , z] = at(along, 0, -0.05)
    mason.box([x, z], [c, s], [0.55, 0.45], FOOT, top - 1.2, ROUGH)
    mason.box([x, z], [c, s], [0.68, 0.58], top - 1.2, top - 0.95, DRESSED)
    mason.box([x, z], [c, s], [0.5, 0.4], top - 0.95, top + 1.1, ROUGH)
    mason.box([x, z], [c, s], [0.6, 0.5], top + 1.1, top + 1.3, DRESSED)
  }
  const teeth = Math.round(total / 1.5)
  for (let k = 0; k < teeth; k++) {
    const u = total * k / teeth, v = total * (k + 1) / teeth, { c, s, top } = on((u + v) / 2), [x, , z] = at((u + v) / 2, 0, 0.3)
    mason.quad(at(u, level(u), 0), at(v, level(v), 0), at(v, level(v), 0.8), at(u, level(u), 0.8), DRESSED, [[u, 0], [v, 0], [v, 0.8], [u, 0.8]])
    mason.quad(at(u, level(u), 0.8), at(v, level(v), 0.8), at(v, level(v) - 0.6, 0.8), at(u, level(u) - 0.6, 0.8), ROUGH, [[u, 0], [v, 0], [v, 0.6], [u, 0.6]])
    mason.quad(at(u, level(u) - 0.6, 0.8), at(v, level(v) - 0.6, 0.8), at(v, level(v) - 0.6, 6), at(u, level(u) - 0.6, 6), ROUGH, [[u, 0], [v, 0], [v, 5], [u, 5]])
    mason.box([x, z], [c, s], [0.42, 0.28], top - 0.2, top + 0.75, ROUGH)
  }
  for (const [along, way] of [[0, 1], [total, -1]]) {
    const top = level(along) - 0.05, corners = [at(along, FOOT, 0.8), at(along, FOOT, 0), at(along, top, 0), at(along, top, 0.8)], inner = [at(along, FOOT, 6), at(along, FOOT, 0.8), at(along, top - 0.55, 0.8), at(along, top - 0.55, 6)]
    for (const [[a, b, c, d], wide] of [[corners, 0.8], [inner, 5.2]]) { const uvs = [[wide, FOOT], [0, FOOT], [0, top], [wide, top]]; mason.quad(...(way > 0 ? [a, b, c, d] : [b, a, d, c]), ROUGH, way > 0 ? uvs : [uvs[1], uvs[0], uvs[3], uvs[2]]) }
  }
}

/** a deck carried on arches or beams between its piers */
function bridge(mason, { x, z, c, s, total, wide, feet, deck, under }) {
  const many = 96, a = [x, z], way = [c * total, s * total], half = wide / 2, rails = 12
  const at = (t, y, j) => [a[0] + way[0] * t - j * half * s, y, a[1] + way[1] * t + j * half * c]
  for (let k = 0; k < many; k++) {
    const t = k / many, u = (k + 1) / many, x = t * total, y = u * total, edge = [[x, 0], [y, 0], [y, wide], [x, wide]]
    mason.quad(at(t, deck(t), 1), at(u, deck(u), 1), at(u, deck(u), -1), at(t, deck(t), -1), ASPHALT, edge)
    mason.quad(at(t, under(t), -1), at(u, under(u), -1), at(u, under(u), 1), at(t, under(t), 1), CONCRETE, edge)
    for (const j of [1, -1]) {
      const sides = [at(t, under(t), j), at(u, under(u), j), at(u, deck(u) + 0.18, j), at(t, deck(t) + 0.18, j)], uvs = [[x, under(t)], [y, under(u)], [y, deck(u) + 0.18], [x, deck(t) + 0.18]]
      if (j > 0) mason.quad(...sides, CONCRETE, uvs)
      else mason.quad(...sides.slice().reverse(), CONCRETE, uvs.reverse())
    }
  }
  for (const [px, pz, , , along, across] of feet) mason.box([px, pz], [c, s], [along, across], SUNK, under(((px - x) * c + (pz - z) * s) / total) + 0.4, ROUGH)
  for (const j of [1, -1]) {
    const off = j * (1 - 0.3 / wide)
    mason.railing(Array.from({ length: rails + 1 }, (_, k) => at(k / rails, deck(k / rails), off)), { span: 1.6, high: 1.08 })
  }
}

/** the saucer lamps that stand along the kerbs of the main bridge */
const LAMP = [[0.11, 0], [0.11, 0.9], [0.065, 1.0], [0.06, 4.15], [0.10, 4.2], [0.20, 4.3], [0.33, 4.52], [0.34, 4.72], [0.27, 4.74], [0.27, 4.95], [0.62, 4.97], [0.64, 5.0], [0.52, 5.1], [0.25, 5.17], [0, 5.19]], ROUND = 28
const SHADE = [KIND.JOINERY, [0.5, 0.5, 0.46]]
function lamps(mason, { x, z, c, s, total, wide, deck }) {
  for (const side of [1, -1]) for (let along = 8; along < total - 6; along += 21) {
    const off = side * (wide / 2 - 2.6)
    mason.turned([x + c * along - s * off, z + s * along + c * off], deck(along / total), LAMP, ROUND, j => j > 4 && j < 8 ? SHADE : IRON)
  }
}

/** the boxes of geraniums along the main bridge: where each tuft stands */
export function flowerBoxes() {
  const { x, z, c, s, total, wide, deck } = crossings.find(({ main }) => main), many = Math.round(total / 0.55)
  return [1, -1].flatMap(side => Array.from({ length: many }, (_, k) => {
    const t = (k + 0.5) / many, off = side * (wide / 2 + 0.02)
    return [x + c * total * t - off * s, deck(t) + 0.72, z + s * total * t + off * c]
  }))
}
export function createStonework(land, material) {
  const mason = new Mason()
  for (const line of stonework.walls) wall(mason, line)
  arcade(mason)
  riverside(mason)
  for (const crossing of crossings) bridge(mason, crossing)
  lamps(mason, crossings.find(({ main }) => main))
  land.add(Object.assign(new THREE.Mesh(mason.geometry(), material), { castShadow: true, receiveShadow: true, customDepthMaterial: shadowOfFacade() }))
}
