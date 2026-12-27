import * as THREE from 'three'
import { fitOut, fitCrane, pierce, wall } from './fittings.js'
import { hookBlock } from './hoist.js'
import { BOAT_DOORS, mouldBoats } from './lifeboats.js'
import { PLATFORM_SIGNS, createSigns } from './signs.js'
import { CLAD, DECK as NONSKID, Fittings, GLASS, GRATING, HELIDECK, LAGGING, METAL, NET, PAINT, PIPE as TUBULAR, RUBBER, Steel, at, chance } from './steel.js'

const YELLOW = 0xd99a12, RED = 0x6e2018, WHITE = 0xd4d6d2, GREY = 0x8f979a, DARK = 0x3d4548, ORANGE = 0xd4500f, GREEN = 0x1f5a40, DECK = 0x4c5a56, PIPE = 0x6d6a66, BLUE = 0x1f4d78, GLAZING = 0x10181c
export const DRAUGHT = 21, UNDERSIDE = 13, MAIN_DECK = 20, HALF_LONG = 44, HALF_WIDE = 37
export const LEGS = [[40, 5.6], [13.5, 4.1], [-13.5, 4.1], [-40, 5.6]].flatMap(([x, radius]) => [-1, 1].map(side => ({ x, z: 29 * side, radius })))
export const CONTROL_ROOM = { origin: at(44, 33.95, 0), eye: at(41.08, 35.55, 0), inside: new THREE.Box3(at(36.7, 33.8, -9), at(43.98, 37.4, 9)) }
export const FLARE = new THREE.Vector3(-69, 37, -52)
export const NAME_REACH = 11
export const DRILL_FLOOR = 30.5, CROWN = 85, ROOF = 33.6

const RIM_LONG = HALF_LONG + 1.4, RIM_WIDE = HALF_WIDE + 1.4
export const WHEEL = 1, WHEEL_HIGH = MAIN_DECK + 1.35
export const mooringLines = ({ x, z, radius }) => radius < 5 ? [] : [0.35, 0.8, 1.25].map(turn => {
  const clearOfDeck = Math.min((RIM_LONG + 0.6 - Math.abs(x)) / Math.cos(turn), (RIM_WIDE + 0.6 - Math.abs(z)) / Math.sin(turn))
  return { angle: Math.atan2(Math.sign(z) * Math.sin(turn), Math.sign(x) * Math.cos(turn)), wheel: Math.max(clearOfDeck, radius + 2.7) - WHEEL }
})

function mooring(s, { x, z, radius }, { angle, wheel }) {
  const dx = Math.cos(angle), dz = Math.sin(angle), spot = (r, y) => at(x + r * dx, y, z + r * dz)
  s.beam(spot(radius + 0.4, -8.5), spot(radius + 0.4, -6), 1.3, 1.1, DARK, { capped: true })
  const path = [spot(radius + 1, -6.4), ...Array.from({ length: 13 }, (_, k) => spot(wheel + WHEEL * Math.cos(k * Math.PI / 24), WHEEL_HIGH + WHEEL * Math.sin(k * Math.PI / 24))), spot(wheel - 1.7, WHEEL_HIGH + 0.75)]
  const reach = [0]
  path.slice(1).forEach((p, i) => reach.push(reach[i] + p.distanceTo(path[i])))
  const along = d => {
    const i = Math.min(reach.findLastIndex(r => r <= d), path.length - 2)
    return path[i].clone().lerp(path[i + 1], (d - reach[i]) / (reach[i + 1] - reach[i]))
  }
  s.use(METAL, 1)
  const across = at(-dz, 0, dx)
  for (let k = 0; k * 0.52 + 0.7 < reach.at(-1); k++) {
    const low = along(k * 0.52), high = along(k * 0.52 + 0.7), broad = (k % 2 ? across.clone() : high.clone().sub(low).normalize().cross(across)).multiplyScalar(0.19)
    const link = [[low, 0], [low, 0.8], [low.clone().lerp(high, 0.25), 1], [low.clone().lerp(high, 0.75), 1], [high, 0.8], [high, 0]]
    s.tube([...link.map(([p, w]) => p.clone().addScaledVector(broad, w)), ...link.slice(1, -1).reverse().map(([p, w]) => p.clone().addScaledVector(broad, -w)), low], 0.075, 0x574a42, { sides: 5 })
  }
  s.use(PAINT, 0.75).beam(spot(wheel - 1.5, MAIN_DECK + 0.95), spot(wheel - 3.1, MAIN_DECK + 0.95), 1.7, 1.8, DARK, { capped: true })
}

function railWithGaps(s, from, to, gaps, hex) {
  const long = from.distanceTo(to), way = to.clone().sub(from).normalize()
  let begin = 0
  for (const [a, b] of [...gaps.map(([p, half]) => { const d = p.clone().sub(from).dot(way); return [d - half, d + half] }).sort((p, q) => p[0] - q[0]), [long, long]]) {
    if (a - begin > 0.3) s.handrail([from.clone().addScaledVector(way, begin), from.clone().addScaledVector(way, Math.min(a, long))], hex)
    begin = b
  }
}

function edgeRails(s) {
  const y = MAIN_DECK + 0.08, corners = [at(-RIM_LONG, y, -RIM_WIDE), at(RIM_LONG, y, -RIM_WIDE), at(RIM_LONG, y, RIM_WIDE), at(-RIM_LONG, y, RIM_WIDE)]
  const chains = LEGS.flatMap(leg => mooringLines(leg).map(({ angle }) => {
    const across = (RIM_LONG - Math.abs(leg.x)) / Math.abs(Math.cos(angle)), out = (RIM_WIDE - Math.abs(leg.z)) / Math.abs(Math.sin(angle)), r = Math.min(across, out)
    return [at(leg.x + r * Math.cos(angle), y, leg.z + r * Math.sin(angle)), 1.2, across < out]
  }))
  corners.forEach((from, i) => {
    const to = corners[(i + 1) % 4], endways = i % 2 === 1
    const here = chains.filter(([p, , isEnd]) => isEnd === endways && Math.abs(endways ? p.x - from.x : p.z - from.z) < 0.1)
    const gates = endways ? [] : BOAT_DOORS.filter(([, side]) => side === Math.sign(from.z)).map(([x]) => [at(x, y, from.z), 0.66])
    railWithGaps(s, from, to, [...here, ...gates])
  })
}

function hull(s) {
  s.use(PAINT, 0.75)
  for (const side of [-1, 1]) {
    const z = 29 * side, top = -11, low = -DRAUGHT
    s.block([-48, low, z - 8], [48, top, z + 8], RED)
    for (const end of [-1, 1]) {
      const face = [[-8, low], [8, low], [8, top], [-8, top]], nose = [[-4.5, low + 2], [4.5, low + 2], [4.5, top], [-4.5, top]]
      face.forEach((p, i) => {
        const j = (i + 1) % 4, q = [at(48 * end, p[1], z + p[0]), at(48 * end, face[j][1], z + face[j][0]), at(54 * end, nose[j][1], z + nose[j][0]), at(54 * end, nose[i][1], z + nose[i][0])]
        s.face(...(end > 0 ? q : q.reverse()), RED)
      })
      const tip = nose.map(([dz, y]) => at(54 * end, y, z + dz))
      s.face(...(end > 0 ? tip.reverse() : tip), RED)
    }
  }
  LEGS.forEach(({ x, z, radius }) => {
    const out = Math.sign(z), corner = radius > 5
    s.pipe(at(x, -11, z), at(x, 1.6, z), radius, RED, { sides: 40 })
    s.pipe(at(x, 1.6, z), at(x, UNDERSIDE, z), radius, YELLOW, { sides: 40 })
    for (const y of [5.5, 9.5]) s.pipe(at(x, y - 0.18, z), at(x, y + 0.18, z), radius + 0.16, YELLOW, { sides: 40, capped: true })
    s.pipe(at(x, UNDERSIDE - 2.2, z), at(x, UNDERSIDE, z), radius, YELLOW, { sides: 40, end: radius + 1.5 })
    s.ladder(at(x, -1, z + out * (radius + 0.3)), at(x, UNDERSIDE - 2.4, z + out * (radius + 0.3)), at(0, 0, out))
    for (let metre = -5; metre <= 7; metre += 0.5) for (const turn of [0.9, 2.24]) {
      const a = out * turn, p = at(x + (radius + 0.03) * Math.cos(a), metre, z + (radius + 0.03) * Math.sin(a)), across = at(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(metre % 1 ? 0.14 : 0.32)
      s.beam(p.clone().sub(across), p.clone().add(across), 0.03, 0.09, WHITE)
    }
    if (!corner) return
    for (const line of mooringLines({ x, z, radius })) mooring(s, { x, z, radius }, line)
    for (const dx of [-2.6, 2.6]) s.pipe(at(x + dx, -11, z - out * (radius + 0.15)), at(x + dx, UNDERSIDE, z - out * (radius + 0.15)), 0.24, YELLOW)
    s.box(x, 3.4, z + out * (radius + 0.9), 4, 0.08, 1.8, GREY, GRATING)
    s.handrail([at(x - 2, 3.46, z + out * radius), at(x - 2, 3.46, z + out * (radius + 1.8)), at(x + 2, 3.46, z + out * (radius + 1.8)), at(x + 2, 3.46, z + out * radius)])
  })
  for (const { x, z, radius } of LEGS.filter(l => l.z > 0)) {
    const r = radius > 5 ? 1.25 : 0.95
    s.pipe(at(x, -7.5, -z), at(x, -7.5, z), r, YELLOW, { sides: 20 })
    for (const side of [-1, 1]) s.pipe(at(x, -6.8, side * (z - radius + 0.6)), at(x, UNDERSIDE, side * 9), r * 0.85, YELLOW, { sides: 20 })
  }
  for (const side of [-1, 1]) for (const [a, b] of [[40, 13.5], [-40, -13.5]]) s.pipe(at(a - Math.sign(a) * 5, -7.5, side * 26), at(b, -7.5, side * 26), 0.8, YELLOW, { sides: 16 })
}

export const edgePanels = side => Array.from({ length: 9 }, (_, i) => ({ x: -36 + 9 * i + 2 * chance(i + side), isDoorway: i % 3 === 0 })).filter(({ x }) => Math.abs(x - 6 * side) >= NAME_REACH + 1.5)

function deckBox(s) {
  s.use(PAINT, 0.55)
  s.block([-HALF_LONG, UNDERSIDE + 0.8, -HALF_WIDE], [HALF_LONG, MAIN_DECK, HALF_WIDE], WHITE)
  s.block([-HALF_LONG - 0.06, MAIN_DECK - 1.1, -HALF_WIDE - 0.06], [HALF_LONG + 0.06, MAIN_DECK - 0.3, HALF_WIDE + 0.06], ORANGE)
  s.box(0, MAIN_DECK + 0.02, 0, 2 * HALF_LONG - 0.4, 0.06, 2 * HALF_WIDE - 0.4, DECK, NONSKID)
  for (let x = -42; x <= 42; x += 2) s.girder(at(x, UNDERSIDE + 0.45, -HALF_WIDE), at(x, UNDERSIDE + 0.45, HALF_WIDE), 0.34, x % 4 ? 0.5 : 0.8, GREY)
  for (let z = -34; z <= 34; z += 8.5) s.girder(at(-HALF_LONG, UNDERSIDE + 0.2, z), at(HALF_LONG, UNDERSIDE + 0.2, z), 0.5, 1.2, GREY)
  for (const side of [-1, 1]) {
    const z = side * HALF_WIDE
    for (let x = -42; x <= 42; x += 3) s.beam(at(x, UNDERSIDE + 0.9, z), at(x, MAIN_DECK - 1.2, z), 0.24, 0.24, WHITE)
    for (const { x, isDoorway } of edgePanels(side)) {
      if (isDoorway) {
        s.box(x, 15.4, z, 1.1, 2.2, 0.16, DARK)
        s.box(x, 14.2, z + side * 0.8, 3.4, 0.06, 1.6, GREY, GRATING)
        for (const dx of [-1.5, 1.5]) s.beam(at(x + dx, 13.2, z), at(x + dx, 14.12, z + side * 1.5), 0.1, 0.1, GREY)
        s.handrail([at(x - 1.7, 14.25, z), at(x - 1.7, 14.25, z + side * 1.6), at(x + 1.7, 14.25, z + side * 1.6), at(x + 1.7, 14.25, z)])
      } else {
        s.box(x, 16.6, z, 2.6, 1.7, 0.3, DARK)
        for (let k = 0; k < 6; k++) s.box(x, 15.95 + 0.27 * k, z + side * 0.17, 2.4, 0.05, 0.12, GREY)
      }
    }
    for (const [y, r, hex] of [[17.9, 0.22, RED], [18.35, 0.12, GREY], [13.9, 0.16, BLUE]]) s.pipe(at(-42, y, z + side * 0.55), at(42, y, z + side * 0.55), r, hex, { sides: 14, capped: true })
  }
  for (const end of [-1, 1]) for (let z = -35; z <= 35; z += 3) s.beam(at(end * HALF_LONG, UNDERSIDE + 0.9, z), at(end * HALF_LONG, MAIN_DECK - 1.2, z), 0.24, 0.24, WHITE)
  const L = RIM_LONG, W = RIM_WIDE
  for (const [a, b, wide] of [[at(-L, 0, W - 0.7), at(L, 0, W - 0.7), 0], [at(-L, 0, 0.7 - W), at(L, 0, 0.7 - W), 0], [at(L - 0.7, 0, -W), at(L - 0.7, 0, W), 0], [at(0.7 - L, 0, -W), at(0.7 - L, 0, W), 0]]) s.beam(a.setY(MAIN_DECK + wide), b.setY(MAIN_DECK + wide), 1.4, 0.06, GREY, { capped: true, kind: GRATING })
  edgeRails(s)
  for (let x = -40; x <= 40; x += 5) for (const side of [-1, 1]) s.beam(at(x, MAIN_DECK - 1.5, side * HALF_WIDE), at(x, MAIN_DECK - 0.1, side * (W - 0.1)), 0.14, 0.14, GREY)
}

const FLIGHT = [29.2, 33.6], LANDING = 1.3, LANES = [2.52, 3.55]
const stairLanding = level => level % 2 ? [FLIGHT[1], FLIGHT[1] + LANDING] : [FLIGHT[0] - LANDING, FLIGHT[0]]

function stairTower(s, side, half) {
  const z = out => side * (half + out), heightOf = level => level < 4 ? MAIN_DECK + 3.3 * level : ROOF - 0.15, outer = 4.06
  for (let level = 1; level <= 4; level++) {
    const [a, b] = stairLanding(level), y = heightOf(level), lane = LANES[(level + 1) % 2], [start, end] = level % 2 ? FLIGHT : FLIGHT.toReversed(), far = level % 2 ? b : a, wall = level < 4 ? 2 : 0.5
    s.stairs(at(start, heightOf(level - 1), z(lane)), at(end, y, z(lane)), 0.9)
    s.box((a + b) / 2, y - 0.03, z((wall + outer) / 2), LANDING, 0.06, outer - wall, GREY, GRATING)
    for (const x of [a, b]) s.box(x, y - 0.16, z((wall + outer) / 2), 0.08, 0.2, outer - wall, GREY)
    for (const out of [2.02, outer]) s.box((a + b) / 2, y - 0.16, z(out), LANDING, 0.2, 0.08, GREY)
    s.handrail([at(far, y, z(wall)), at(far, y, z(outer)), at(end, y, z(outer))])
    if (level === 4) s.handrail([at(end, y, z(wall)), at(end, y, z(LANES[0] + 0.52))])
  }
  for (const [x, top] of [[FLIGHT[0] - LANDING, 4], [FLIGHT[0], 4], [FLIGHT[1], 3], [FLIGHT[1] + LANDING, 3]]) s.beam(at(x, MAIN_DECK, z(outer)), at(x, heightOf(top) - 0.1, z(outer)), 0.14, 0.14, WHITE)
}

function quarters(s) {
  const from = 25, to = 42, half = 25
  s.use(PAINT, 0.3)
  s.block([from, MAIN_DECK, -half], [to, ROOF - 0.4, half], WHITE)
  for (let floor = 0; floor < 4; floor++) {
    const y = MAIN_DECK + 3.3 * floor
    if (floor) s.block([from - 0.08, y - 0.14, -half - 0.08], [to + 0.08, y + 0.14, half + 0.08], GREY)
    for (let z = -23; z <= 23; z += 2.3) for (const [x, way] of [[to, 1], [from, -1]]) {
      s.box(x, y + 1.9, z, 0.14, 1.15, 1.3, DARK)
      s.box(x + 0.05 * way, y + 1.9, z, 0.12, 0.95, 1.1, GLAZING, GLASS)
    }
    for (const x of [27.2, 29.8, 32.4, 37.6, 40.2]) for (const side of [-1, 1]) {
      s.box(x, y + 1.9, side * half, 1.3, 1.15, 0.14, DARK)
      s.box(x, y + 1.9, side * (half + 0.05), 1.1, 0.95, 0.12, GLAZING, GLASS)
    }
    if (floor) for (const side of [-1, 1]) {
      s.box((from + to) / 2, y, side * (half + 1), to - from, 0.06, 2, GREY, GRATING)
      const [a, b] = stairLanding(floor)
      railWithGaps(s, at(from, y + 0.05, side * (half + 2)), at(to, y + 0.05, side * (half + 2)), [[at((a + b) / 2, y, 0), LANDING / 2]])
    }
  }
  for (const side of [-1, 1]) stairTower(s, side, half)
  s.box((from + to) / 2, ROOF - 0.3, 0, to - from + 1, 0.25, 2 * half + 1, GREY, NONSKID)
  const [a, b] = stairLanding(4), edge = half + 0.4, y = ROOF - 0.15, corner = (x, z) => at(x, y, z)
  s.handrail([corner(a, -edge), corner(from - 0.4, -edge), corner(from - 0.4, edge), corner(a, edge)])
  s.handrail([corner(b, edge), corner(to + 0.4, edge), corner(to + 0.4, 14)])
  s.handrail([corner(b, -edge), corner(to + 0.4, -edge)])
  const bridge = 9
  s.block([32, ROOF - 0.2, -bridge], [36.66, ROOF + 3.8, bridge], WHITE)
  s.block([31.6, ROOF + 3.8, -bridge - 0.5], [44.8, ROOF + 4.15, bridge + 0.5], GREY, NONSKID)
  for (const x of [33, 34.45, 35.9]) for (const side of [-1, 1]) s.box(x, ROOF + 2.1, side * bridge, 1.2, 1.5, 0.16, GLAZING, GLASS)
  s.box(41.5, ROOF + 0.02, 11.6, 6.4, 0.16, 5.2, GREY)
  s.handrail([at(38.3, ROOF + 0.1, 14.2), at(44.7, ROOF + 0.1, 14.2), at(44.7, ROOF + 0.1, 9)])
  s.handrail([at(31.8, ROOF + 4.15, -bridge - 0.3), at(44.6, ROOF + 4.15, -bridge - 0.3), at(44.6, ROOF + 4.15, bridge + 0.3), at(31.8, ROOF + 4.15, bridge + 0.3)], undefined, true)
  for (const [x, z, r] of [[36, -5.8, 1.5], [37.5, 6.6, 1.1], [41.5, 5.6, 0.7]]) {
    s.pipe(at(x, ROOF + 4, z), at(x, ROOF + 5, z), 0.35, GREY)
    s.use(PAINT, 0.05).ball(at(x, ROOF + 5 + r * 0.85, z), r, 0xe4e6e3, { rows: 20, sides: 32 })
    s.use(PAINT, 0.3)
  }
  s.lattice(at(37, ROOF + 4.1, 0), at(37, ROOF + 19, 0), 1.3, 0.5, 12, ORANGE, { chord: 0.12, brace: 0.05, round: true, colourAt: f => Math.floor(f * 5) % 2 ? WHITE : ORANGE })
  for (const [dx, dz, y] of [[1.4, 0.6, 13], [-1.2, -0.8, 11], [0.4, -1.5, 15]]) {
    s.beam(at(37, ROOF + y, 0), at(37 + dx, ROOF + y, dz), 0.06, 0.06, GREY)
    s.pipe(at(37 + dx, ROOF + y, dz), at(37 + dx, ROOF + y + 3.4, dz), 0.03, WHITE, { sides: 5 })
  }
}

function controlRoom(s, clear) {
  const y = ROOF - 0.2, tall = 4, panes = { low: CONTROL_ROOM.origin.y + 1 - y, high: CONTROL_ROOM.origin.y + 2.5 - y, wide: 1.2 }, half = 9.03, front = 44.03, long = front - 36.66
  const face = (origin, along, length, gaps) => pierce(s, clear, wall({ near: () => s }, null, origin, along, length, tall), [0, length], gaps, panes, WHITE)
  const beside = Array.from({ length: 5 }, (_, k) => 0.88 + 1.45 * k)
  face(at(front, y, half), at(0, 0, -1), 2 * half, Array.from({ length: 13 }, (_, k) => half - 8.4 + 1.4 * k))
  face(at(front, y, -half), at(-1, 0, 0), long, beside)
  face(at(36.66, y, half), at(1, 0, 0), long, beside.map(u => long - u).reverse())
}

function helideck(s) {
  s.use(PAINT, 0.3)
  const c = at(53, 38.6, -16), r = 12.2, rim = (radius, y = 0, turn = 0) => Array.from({ length: 8 }, (_, i) => at(c.x + radius * Math.cos((i + 0.5) * Math.PI / 4 + turn), c.y + y, c.z + radius * Math.sin((i + 0.5) * Math.PI / 4 + turn)))
  const top = rim(r), under = rim(r, -0.5), net = rim(r + 1.6, 0.05)
  top.forEach((p, i) => {
    const j = (i + 1) % 8, up = (a, y) => at(a.x, a.y + y, a.z)
    s.face(c, top[j], p, p.clone().lerp(c, 0.5), GREEN, HELIDECK)
    s.face(p, top[j], under[j], under[i], GREY)
    s.face(under[i], under[j], at(c.x, c.y - 0.5, c.z), under[i].clone().lerp(at(c.x, c.y - 0.5, c.z), 0.5), GREY)
    s.face(p, net[i], net[j], top[j], DARK, NET)
    s.face(p, top[j], net[j], net[i], DARK, NET)
    s.beam(net[i], net[j], 0.08, 0.08, WHITE)
    s.beam(p, net[i], 0.1, 0.1, GREY)
    const inner = p.clone().lerp(c, 0.045), next = top[j].clone().lerp(c, 0.045)
    s.beam(up(inner, 0.02), up(next, 0.02), 0.4, 0.02, WHITE)
  })
  const ring = Array.from({ length: 33 }, (_, i) => at(c.x + 5.6 * Math.cos(i * Math.PI / 16), c.y + 0.02, c.z + 5.6 * Math.sin(i * Math.PI / 16)))
  ring.slice(1).forEach((p, i) => s.beam(ring[i], p, 0.85, 0.02, 0xd9b01c))
  for (const dz of [-1.35, 1.35]) s.box(c.x, c.y + 0.03, c.z + dz, 4, 0.02, 0.6, WHITE)
  s.box(c.x, c.y + 0.03, c.z, 0.6, 0.02, 2.7, WHITE)
  const feet = [at(42, ROOF - 0.3, -11), at(42, ROOF - 0.3, -24), at(42, 26, -9), at(42, 26, -23), at(HALF_LONG, MAIN_DECK, -24), at(HALF_LONG, MAIN_DECK, -8)]
  const heads = [at(44, 38.1, -11), at(44, 38.1, -21), at(53, 38.1, -8), at(53, 38.1, -24), at(60, 38.1, -21), at(60, 38.1, -11)]
  feet.forEach((f, i) => s.pipe(f, heads[i], 0.28, WHITE))
  for (let k = -9; k <= 9; k += 3) {
    s.beam(at(c.x - 10, c.y - 0.75, c.z + k), at(c.x + 10, c.y - 0.75, c.z + k), 0.2, 0.5, GREY)
    s.beam(at(c.x + k, c.y - 1.1, c.z - 10), at(c.x + k, c.y - 1.1, c.z + 10), 0.2, 0.5, GREY)
  }
  s.stairs(at(34.5, ROOF - 0.1, -16), at(41, c.y, -16), 1)
}

function drillFloor(s) {
  const f = DRILL_FLOOR, [x0, x1, half] = [-13, 11, 12]
  s.use(PAINT, 0.65)
  for (const x of [x0, -5, 3, x1]) for (const z of [-half, half]) s.beam(at(x, MAIN_DECK, z), at(x, f - 0.6, z), 0.9, 0.9, YELLOW)
  for (const z of [-half, half]) for (const [a, b] of [[x0, -5], [-5, 3], [3, x1]]) {
    s.beam(at(a, MAIN_DECK, z), at(b, f - 0.6, z), 0.4, 0.4, YELLOW)
    s.beam(at(b, MAIN_DECK, z), at(a, f - 0.6, z), 0.4, 0.4, YELLOW)
  }
  for (const x of [x0, x1]) for (const [a, b] of [[-half, 0], [0, half]]) {
    s.beam(at(x, MAIN_DECK, a), at(x, f - 0.6, b), 0.4, 0.4, YELLOW)
    s.beam(at(x, MAIN_DECK, b), at(x, f - 0.6, a), 0.4, 0.4, YELLOW)
  }
  s.block([x0 - 0.5, f - 0.8, -half - 0.5], [x1 + 0.5, f - 0.04, half + 0.5], GREY)
  s.box((x0 + x1) / 2, f - 0.02, 0, x1 - x0 + 0.9, 0.04, 2 * half + 0.9, 0x5a5f5d, NONSKID)
  s.handrail([at(x0, f, -half), at(x1, f, -half), at(x1, f, half), at(x0, f, half)])
  railWithGaps(s, at(x0, f, -half), at(x0, f, half), [-1, 1].map(side => [at(x0, f, side * 11.15), 0.6]))
  for (const [y, h] of [[24, 3.4]]) for (const z of [-5, 5]) s.block([-6, y - h, z - 1.8], [4, y + h, z + 1.8], z > 0 ? BLUE : DARK)
  const mid = -1, foot = 6.4
  const edge = foot + 0.35, sheet = 0xbcc3c3
  for (const side of [-1, 1]) s.box(mid, f + 4.2, side * edge, 2 * edge, 8.4, 0.1, sheet, CLAD)
  s.box(mid + edge, f + 4.2, 0, 0.1, 8.4, 2 * edge, sheet, CLAD)
  for (const side of [-1, 1]) s.box(mid - edge, f + 4.2, side * (edge + 2.5) / 2, 0.1, 8.4, edge - 2.5, sheet, CLAD)
  s.box(mid - edge, f + 7.4, 0, 0.1, 2, 5, sheet, CLAD)
  s.lattice(at(mid, f, 0), at(mid, CROWN - 4, 0), 2 * foot, 4.2, 13, WHITE, { chord: 0.42, brace: 0.2, crossed: true, colourAt: g => g > 0.92 || g > 0.42 && g < 0.5 ? ORANGE : 0xbfc5c6 })
  s.block([mid - 2.9, CROWN - 4, -2.9], [mid + 2.9, CROWN - 3.6, 2.9], GREY)
  s.handrail([at(mid - 2.9, CROWN - 3.6, -2.9), at(mid + 2.9, CROWN - 3.6, -2.9), at(mid + 2.9, CROWN - 3.6, 2.9), at(mid - 2.9, CROWN - 3.6, 2.9)], undefined, true)
  s.lattice(at(mid, CROWN - 3.6, 0), at(mid, CROWN, 0), 3, 1.8, 2, ORANGE, { chord: 0.2, brace: 0.12 })
  for (const z of [-0.8, 0, 0.8]) s.pipe(at(mid - 0.12, CROWN - 2.4, z), at(mid + 0.12, CROWN - 2.4, z), 0.9, DARK, { sides: 18, capped: true })
  const monkey = f + 26
  s.box(mid - 1.6, monkey, 0, 3, 0.06, 8, GREY, GRATING)
  s.handrail([at(mid - 3, monkey, -4), at(mid - 3, monkey, 4)])
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) s.pipe(at(mid + 1.2 + 0.32 * j, f, -3.4 + 0.3 * i), at(mid + 1.0 + 0.32 * j, monkey + 1.6, -3.2 + 0.3 * i), 0.08, PIPE, { sides: 6, kind: TUBULAR })
  s.ladder(at(mid - foot + 0.4, f + 8.6, foot - 1.2), at(mid - 2.3, CROWN - 4, 2.2), at(-1, 0, 0))
  s.block([x1 - 4.4, f, -half + 0.6], [x1 - 0.4, f + 3.4, -half + 6.6], WHITE)
  for (let k = 0; k < 4; k++) s.box(x1 - 4.4, f + 2, -half + 1.6 + 1.3 * k, 0.14, 1.3, 1.1, GLAZING, GLASS)
  s.block([x1 - 5, f, 5], [x1 - 0.6, f + 3.2, 11], BLUE)
  s.pipe(at(x1 - 2.8, f + 1.6, 6), at(x1 - 2.8, f + 1.6, 10), 1.15, DARK, { sides: 20, capped: true })
  for (const side of [-1, 1]) {
    const x = x0 - 1.15, outer = x - 0.62, inner = x0 - 0.45, head = side * 10.5, end = side * 12.45
    s.stairs(at(x, MAIN_DECK, side * 2.3), at(x, f, head), 1.1)
    s.box((outer + inner) / 2, f - 0.03, (head + end) / 2, inner - outer, 0.06, 1.95, GREY, GRATING)
    for (const z of [head, end]) {
      s.box((outer + inner) / 2, f - 0.17, z, inner - outer, 0.22, 0.1, YELLOW)
      s.beam(at(outer + 0.06, MAIN_DECK, z), at(outer + 0.06, f - 0.06, z), 0.16, 0.16, YELLOW)
      s.beam(at(x0 - 0.4, f - 2, z), at(outer + 0.06, f - 0.2, z), 0.1, 0.1, YELLOW)
    }
    s.box(outer, f - 0.17, (head + end) / 2, 0.1, 0.22, 1.95, YELLOW)
    s.handrail([at(outer, f, head), at(outer, f, end), at(inner, f, end)])
  }
  s.pipe(at(mid, -DRAUGHT, 0), at(mid, UNDERSIDE + 2, 0), 0.55, GREY, { sides: 14 })
  for (const [dx, dz] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) s.pipe(at(mid + dx, -DRAUGHT, dz), at(mid + dx, UNDERSIDE + 1, dz), 0.1, YELLOW, { sides: 6 })
}

function pipeRacks(s) {
  for (const [z0, long, rows, r, hex] of [[-9.5, 13, 5, 0.16, PIPE], [-4.4, 12, 4, 0.24, 0x5b4335], [4.6, 13, 5, 0.16, PIPE], [9.6, 12, 4, 0.27, 0x47525a]]) {
    const across = 4.4
    s.use(PAINT, 0.7)
    for (const x of [-20, -26, -32]) {
      s.beam(at(x, MAIN_DECK + 1, z0 - across / 2), at(x, MAIN_DECK + 1, z0 + across / 2), 0.4, 0.4, YELLOW)
      for (const side of [-1, 1]) s.beam(at(x, MAIN_DECK, z0 + side * (across / 2)), at(x, MAIN_DECK + 3.4, z0 + side * (across / 2)), 0.26, 0.26, YELLOW)
    }
    for (let row = 0; row < rows; row++) for (let k = 0; k < Math.floor(across / (2 * r)) - 1; k++) {
      const slip = 0.5 * chance(k * 7 + row * 31 + z0), y = MAIN_DECK + 1.2 + r + row * r * 1.78, z = z0 - across / 2 + 0.2 + r + 2 * r * k + (row % 2 ? r : 0)
      s.pipe(at(-26 - long / 2 - slip, y, z), at(-26 + long / 2 - slip, y, z), r, hex, { sides: 10, capped: true, kind: TUBULAR, tip: 0x15110e })
    }
  }
  s.use(PAINT, 0.8)
  s.beam(at(-36, MAIN_DECK + 1.6, 0), at(-14, DRILL_FLOOR - 1, 0), 2.2, 0.3, YELLOW, { capped: true })
  for (const side of [-1, 1]) s.beam(at(-36, MAIN_DECK + 2, side * 1.1), at(-14, DRILL_FLOOR - 0.6, side * 1.1), 0.2, 0.7, YELLOW)
  for (let i = 0; i < 4; i++) s.beam(at(-34 + 5 * i, MAIN_DECK, 0), at(-34 + 5 * i, MAIN_DECK + 2 + 1.9 * i, 0), 1.6, 0.3, YELLOW)
}

function machinery(s) {
  const module = (x, z, long, wide, tall, hex, y = MAIN_DECK) => {
    s.use(PAINT, 0.5).block([x - long / 2, y, z - wide / 2], [x + long / 2, y + tall, z + wide / 2], hex, CLAD)
    s.box(x, y + tall + 0.02, z, long - 0.1, 0.05, wide - 0.1, GREY, NONSKID)
    for (const end of [-1, 1]) for (const side of [-1, 1]) s.box(x + end * long / 2, y + tall / 2, z + side * wide / 2, 0.24, tall, 0.24, GREY)
    for (const v of [0.1, tall - 0.1]) s.box(x, y + v, z, long + 0.16, 0.2, wide + 0.16, GREY)
    s.handrail([at(x - long / 2, y + tall, z - wide / 2), at(x + long / 2, y + tall, z - wide / 2), at(x + long / 2, y + tall, z + wide / 2), at(x - long / 2, y + tall, z + wide / 2)], undefined, true)
  }
  module(12, -26, 18, 12, 6, 0xb9bfbd)
  module(14, 26, 14, 12, 5, 0xb9bfbd)
  module(-28, 27, 22, 11, 7, WHITE)
  module(-30, -26, 16, 11, 5.4, 0xb9bfbd)
  module(-41, 0, 5, 16, 4, WHITE)
  for (let i = 0; i < 6; i++) {
    const x = -36 + 3.1 * i
    const elbow = at(x, MAIN_DECK + 15.3, 27), lean = at(-0.63, 0.77, 0).normalize(), mouth = elbow.clone().addScaledVector(lean, 2.2)
    s.run([at(x, MAIN_DECK + 7, 27), elbow, mouth], 0.55, 0x7c7772, { sides: 24, bend: 0.95, kind: METAL })
    s.hoop(mouth, lean, 0.55, 0.035, 0x4a4440, { segments: 24, kind: METAL })
    s.pipe(mouth.clone().addScaledVector(lean, -0.9), mouth, 0.51, 0x14110f, { sides: 24, capped: false, kind: METAL })
    s.pipe(mouth.clone().addScaledVector(lean, -0.95), mouth.clone().addScaledVector(lean, -0.9), 0.52, 0x080706, { sides: 24, capped: true, kind: RUBBER })
    s.pipe(at(x, MAIN_DECK + 12.5, 27), at(x, MAIN_DECK + 12.85, 27), 0.85, 0xb4b8ba, { sides: 20, end: 0.57, kind: LAGGING })
    s.pipe(at(x, MAIN_DECK + 9, 27), at(x, MAIN_DECK + 12.5, 27), 0.85, 0xb4b8ba, { sides: 20, capped: true, kind: LAGGING })
  }
  s.use(PAINT, 0.35)
  for (let i = 0; i < 5; i++) for (const row of [0, 1]) {
    const x = 5 + 3.6 * i, z = -28.4 + 4.6 * row, y = MAIN_DECK + 6
    s.pipe(at(x, y + 1, z), at(x, y + 6, z), 1.45, WHITE, { sides: 28, capped: true })
    s.ball(at(x, y + 6, z), 1.45, WHITE, { squash: 0.45, rows: 10, sides: 28 })
    s.pipe(at(x, y + 1, z), at(x, y - 0.4, z), 1.45, WHITE, { sides: 28, end: 0.35 })
    for (const a of [0.8, 2.4, 4, 5.5]) s.beam(at(x + 1.3 * Math.cos(a), y, z + 1.3 * Math.sin(a)), at(x + 1.3 * Math.cos(a), y + 1.6, z + 1.3 * Math.sin(a)), 0.14, 0.14, GREY)
  }
  CONTAINERS.forEach(({ x, z, long, hex }) => {
    s.use(PAINT, 0.7).block([x - long / 2, MAIN_DECK + 0.12, z - 1.2], [x + long / 2, MAIN_DECK + 2.6, z + 1.2], hex, CLAD)
    for (const y of [0.16, 2.56]) for (const side of [-1, 1]) {
      s.box(x, MAIN_DECK + y, z + side * 1.22, long + 0.1, 0.16, 0.12, hex)
      s.box(x + side * long / 2, MAIN_DECK + y, z, 0.12, 0.16, 2.5, hex)
    }
    for (const end of [-1, 1]) for (const side of [-1, 1]) s.box(x + end * long / 2, MAIN_DECK + 1.36, z + side * 1.2, 0.16, 2.5, 0.16, hex)
  })
  s.use(PAINT, 0.6)
  for (const [z, r, hex, y] of [[13.6, 0.3, RED, 1.2], [14.4, 0.2, GREY, 1.2], [14.95, 0.2, BLUE, 1.2], [-14, 0.36, GREY, 1.4], [-14.9, 0.2, YELLOW, 1.2], [-15.4, 0.14, 0x2c6b4a, 1.2]]) {
    s.run([at(-38, MAIN_DECK + y, z), at(22.5, MAIN_DECK + y, z), at(22.5, MAIN_DECK + 4.6, z), at(25, MAIN_DECK + 4.6, z)], r, hex, { sides: 14 })
    for (let x = -36; x < 20; x += 6) s.beam(at(x, MAIN_DECK, z), at(x, MAIN_DECK + y, z), 0.14, 0.3, GREY)
  }
}

function flareBoom(s) {
  const root = at(-HALF_LONG + 1, MAIN_DECK + 2, -HALF_WIDE + 3), tip = FLARE.clone().add(at(0.6, -1.6, 0.6))
  s.use(PAINT, 0.8).lattice(root, tip, 3, 1.2, 16, YELLOW, { chord: 0.2, brace: 0.1, round: true })
  for (const d of [-0.35, 0, 0.35]) s.pipe(root.clone().add(at(d, 0.2, -d)), tip.clone().add(at(d, 0.2, -d)), 0.11, GREY, { sides: 7 })
  s.pipe(tip, FLARE, 0.3, DARK, { sides: 12, end: 0.5 })
  const post = root.clone().add(at(3, 15, 3))
  s.beam(at(post.x, MAIN_DECK, post.z), post, 0.5, 0.5, YELLOW)
  for (const f of [0.5, 0.94]) s.pipe(post, root.clone().lerp(tip, f), 0.04, DARK, { sides: 4 })
}

export const CONTAINERS = [BLUE, ORANGE, 0x2c6b4a, WHITE, ORANGE, BLUE, 0x8a8f3a].map((hex, i) => ({ hex, x: -14 + 6.6 * (i % 4), z: i < 4 ? 17.8 : -17.8, long: chance(i) > 0.6 ? 3 : 6 }))

export const CRANES = [{ at: at(2, 0, HALF_WIDE - 3.4), rest: 2.4, sweep: 0.5, reach: 40 }, { at: at(-9, 0, 3.4 - HALF_WIDE), rest: -2.5, sweep: 0.35, reach: 36 }]
const CRANE_BASE = MAIN_DECK + 14
export const HOOK_FROM = reach => at(1.4 + reach * Math.cos(0.72), CRANE_BASE + 1.6 + reach * Math.sin(0.72), 0)

function boomHeel(s, { base, heel, foot, over }) {
  const wide = 0.95, corner = (z, up) => foot.clone().addScaledVector(over, up * wide).setZ(z * wide), pin = z => heel.clone().setZ(z)
  for (const z of [-1, 1]) {
    for (const up of [-1, 1]) s.pipe(pin(z * wide), corner(z, up), 0.12, ORANGE, { sides: 10 })
    const chordAt = (up, f) => pin(z * wide).lerp(corner(z, up), f)
    for (const [a, b] of [[0.45, 0.45], [0.45, 0.75], [0.75, 0.75], [0.75, 1]]) s.pipe(chordAt(-1, a), chordAt(1, b), 0.05, ORANGE, { sides: 8 })
    s.pipe(pin(z * wide - 0.1), pin(z * wide + 0.1), 0.3, ORANGE, { sides: 24, capped: true })
    for (const d of [-0.19, 0.19]) {
      const back = y => at(1.55, base + y, z * wide + d)
      s.beam(back(1.25), pin(z * wide + d), 0.09, 0.62, ORANGE, { capped: true })
      s.beam(back(0.65), pin(z * wide + d), 0.09, 0.2, ORANGE, { capped: true })
      s.pipe(pin(z * wide + d - 0.05), pin(z * wide + d + 0.05), 0.33, ORANGE, { sides: 24, capped: true })
    }
    s.pipe(pin(z * wide - 0.32), pin(z * wide + 0.32), 0.13, DARK, { sides: 16, capped: true, kind: METAL })
    s.box(1.63, base + 1.05, z * wide, 0.07, 1.5, 0.75, ORANGE)
  }
  s.pipe(pin(-wide), pin(wide), 0.15, ORANGE, { sides: 14 })
  for (const up of [-1, 1]) {
    s.pipe(corner(-1, up), corner(1, up), 0.09, ORANGE, { sides: 10 })
    s.pipe(pin(up * wide), corner(-up, 1), 0.05, ORANGE, { sides: 8 })
  }
}

function craneTop(reach) {
  const s = new Steel(5).use(PAINT, 0.5), base = CRANE_BASE, heel = at(2.15, base + 1.25, 0), head = HOOK_FROM(reach), mast = at(-2.4, base + 9.5, 0)
  const along = head.clone().sub(heel).normalize(), over = at(-along.y, along.x, 0), foot = heel.clone().addScaledVector(along, 2.4)
  s.pipe(at(0, base - 0.4, 0), at(0, base + 0.4, 0), 2.1, DARK, { sides: 24, capped: true })
  s.block([-5.6, base + 0.4, -1.9], [1.6, base + 3.6, 1.9], ORANGE)
  s.block([0.2, base + 0.6, 1.9], [2.8, base + 3.4, 3.7], WHITE)
  s.box(2.85, base + 2.2, 2.8, 0.12, 1.7, 1.5, GLAZING, GLASS)
  s.box(1.6, base + 2.2, 3.72, 2, 1.7, 0.12, GLAZING, GLASS)
  for (const side of [-1, 1]) {
    s.beam(at(1, base + 3.4, side * 1.4), at(mast.x, mast.y, side * 0.5), 0.3, 0.3, ORANGE)
    s.beam(at(-5, base + 3.4, side * 1.4), at(mast.x, mast.y, side * 0.5), 0.3, 0.3, ORANGE)
    s.pipe(at(mast.x, mast.y, side * 0.4), at(head.x - 1.2, head.y - 0.6, side * 0.4), 0.045, DARK, { sides: 4 })
  }
  s.lattice(foot, head, 1.9, 1.1, 30, ORANGE, { chord: 0.16, brace: 0.07, round: true, colourAt: f => f > 0.86 ? WHITE : ORANGE })
  s.pipe(at(head.x, head.y, -0.6), at(head.x, head.y, 0.6), 0.6, DARK, { sides: 20, capped: true })
  boomHeel(s, { base, heel, foot, over })
  fitCrane(s, { base, foot, head, mast })
  return s.geometry()
}

function travellingBlock() {
  const s = new Steel(11)
  s.box(0, 0, 0, 1.2, 2.6, 1.8, YELLOW)
  s.box(0, -3.2, 0, 1.5, 3, 1.5, BLUE)
  s.pipe(at(0, -1.2, 0), at(0, -2, 0), 0.3, DARK)
  s.pipe(at(0, -4.6, 0), at(0, -19, 0), 0.12, PIPE)
  return s.geometry()
}

const DECK_LAMPS = [[-40, -20], [-40, 20], [20, -19], [20, 19]], FLOOR_LAMPS = [[-13, -12], [-13, 12], [11, 12], [11, -12]]

function lampPosts(s) {
  for (const [x, z] of DECK_LAMPS) s.pipe(at(x, MAIN_DECK, z), at(x, MAIN_DECK + 8.2, z), 0.13, GREY)
  for (const [x, z] of FLOOR_LAMPS) s.pipe(at(x, DRILL_FLOOR, z), at(x, DRILL_FLOOR + 5.2, z), 0.1, GREY)
}

export async function buildPlatform(material) {
  const s = new Steel(), clear = new Steel(), fine = new Fittings(), signs = createSigns(PLATFORM_SIGNS), group = new THREE.Group()
  for (const part of [hull, deckBox, quarters, helideck, drillFloor, pipeRacks, machinery, mouldBoats, flareBoom, lampPosts]) part(s)
  controlRoom(s, clear)
  for (const { at: { x, z } } of CRANES) {
    s.pipe(at(x, UNDERSIDE + 1, z), at(x, CRANE_BASE - 0.4, z), 1.7, YELLOW, { sides: 24 })
    s.ladder(at(x - 2, MAIN_DECK, z), at(x - 2, CRANE_BASE, z), at(-1, 0, 0))
    s.pipe(at(x, CRANE_BASE - 1.3, z), at(x, CRANE_BASE - 1.1, z), 3.1, GREY, { sides: 20, capped: true })
  }
  const mesh = geometry => Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, frustumCulled: false })
  const frame = s.geometry()
  group.add(mesh(frame))
  await fitOut(fine, signs)
  const fittings = fine.geometries().map(geometry => {
    geometry.computeBoundingSphere()
    const fitting = mesh(geometry)
    fitting.frustumCulled = true
    fitting.userData.slight = true
    group.add(fitting)
    return fitting
  })
  const cranes = CRANES.map(({ at: { x, z }, reach }) => {
    const top = new THREE.Group(), line = new THREE.Group()
    top.position.set(x, 0, z)
    line.position.copy(HOOK_FROM(reach))
    line.name = 'hoist'
    line.add(mesh(hookBlock(23)))
    top.add(mesh(craneTop(reach)), line)
    group.add(top)
    return { top, line }
  })
  const block = mesh(travellingBlock())
  block.position.set(-1, DRILL_FLOOR + 32, 0)
  group.add(block)
  const lamps = []
  const lamp = (x, y, z, colour = 0xffdfae, size = 1, towards) => lamps.push({ x, y, z, colour, size, towards })
  for (let x = -40; x <= 40; x += 10) for (const side of [-1, 1]) lamp(x, MAIN_DECK - 1.6, side * (HALF_WIDE + 0.75), 0xffd9a0, 0.8, [0, -1, side * 0.35])
  for (let y = DRILL_FLOOR + 9; y < CROWN - 5; y += 8) for (const side of [-1, 1]) lamp(-1 + side * (6.2 - 4.1 * (y - DRILL_FLOOR) / 51), y, side * (6.2 - 4.1 * (y - DRILL_FLOOR) / 51), 0xfff1d6, 1.1, [-side * 0.5, -1, -side * 0.5])
  for (const [x, z] of FLOOR_LAMPS) lamp(x, DRILL_FLOOR + 5, z, 0xfff1d6, 1.6, [-x * 0.06, -1, -z * 0.06])
  for (const [x, z] of DECK_LAMPS) lamp(x, MAIN_DECK + 8, z, 0xffe2b4, 1.5, [-Math.sign(x) * 0.3, -1, -Math.sign(z) * 0.3])
  for (let i = 0; i < 16; i++) lamp(53 + 12.4 * Math.cos(i * Math.PI / 8), 38.9, -16 + 12.4 * Math.sin(i * Math.PI / 8), 0x7dffb0, 0.55)
  lamp(-1, CROWN + 0.8, 0, 0xff2a18, 1.9)
  lamp(37, ROOF + 19.4, 0, 0xff2a18, 1.4)
  const sockAt = at(41, ROOF + 8.6, -11)
  return { sockAt, group, cranes, block, lamps, frame, fittings, signs, glass: clear.geometry() }
}
