import * as THREE from 'three'
import { GLASS, NET, Steel, at } from './steel.js'

const YELLOW = 0xd99a12, RED = 0x6e2018, WHITE = 0xd4d6d2, GREY = 0x8f979a, DARK = 0x3d4548, ORANGE = 0xd4500f, GREEN = 0x1f5a40, DECK = 0x4c5a56, PIPE = 0x6d6a66, BLUE = 0x1f4d78, GLAZING = 0x10181c
export const DRAUGHT = 21, UNDERSIDE = 13, MAIN_DECK = 20, HALF_LONG = 44, HALF_WIDE = 37
export const LEGS = [[40, 5.6], [13.5, 4.1], [-13.5, 4.1], [-40, 5.6]].flatMap(([x, radius]) => [-1, 1].map(side => ({ x, z: 29 * side, radius })))
export const LOOKOUT = new THREE.Vector3(41.4, 39.45, 1.2)
export const FLARE = new THREE.Vector3(-69, 37, -52)
const DRILL_FLOOR = 30.5, CROWN = 85, ROOF = 33.6

const chance = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s) }

function hull(s) {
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
    s.ladder(at(x, -1, z + out * (radius + 0.3)), at(x, UNDERSIDE + 0.5, z + out * (radius + 0.3)), at(0, 0, out))
    for (let metre = -4; metre <= 7; metre += 0.5) for (const turn of [0.9, 2.24]) {
      const a = out * turn, p = at(x + (radius + 0.03) * Math.cos(a), metre, z + (radius + 0.03) * Math.sin(a)), across = at(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(metre % 1 ? 0.14 : 0.32)
      s.beam(p.clone().sub(across), p.clone().add(across), 0.03, 0.09, WHITE)
    }
    if (!corner) return
    for (const turn of [0.35, 0.8, 1.25]) {
      const a = Math.atan2(out * Math.sin(turn), Math.sign(x) * Math.cos(turn)), dx = Math.cos(a), dz = Math.sin(a), rim = r => y => at(x + r * dx, y, z + r * dz)
      s.beam(rim(radius + 0.4)(-8.5), rim(radius + 0.4)(-6), 1.3, 1.1, DARK, { capped: true })
      const chain = rim(radius + 0.7)
      for (let y = -6; y < MAIN_DECK - 1; y += 0.62) s.beam(chain(y), chain(y + 0.56), Math.round(y / 0.62) % 2 ? 0.34 : 0.12, Math.round(y / 0.62) % 2 ? 0.12 : 0.34, 0x4a3a30)
      s.beam(at(x + (radius + 1.8) * dx, MAIN_DECK + 0.9, z + (radius + 1.8) * dz), at(x + (radius - 1.6) * dx, MAIN_DECK + 0.9, z + (radius - 1.6) * dz), 2.4, 1.8, DARK, { capped: true })
    }
    for (const dx of [-2.6, 2.6]) s.pipe(at(x + dx, -11, z - out * (radius + 0.15)), at(x + dx, UNDERSIDE, z - out * (radius + 0.15)), 0.24, YELLOW)
    s.box(x, 3.4, z + out * (radius + 0.9), 4, 0.12, 1.8, GREY)
    s.handrail([at(x - 2, 3.46, z + out * radius), at(x - 2, 3.46, z + out * (radius + 1.8)), at(x + 2, 3.46, z + out * (radius + 1.8)), at(x + 2, 3.46, z + out * radius)])
  })
  for (const { x, z, radius } of LEGS.filter(l => l.z > 0)) {
    const r = radius > 5 ? 1.25 : 0.95
    s.pipe(at(x, -7.5, -z), at(x, -7.5, z), r, YELLOW, { sides: 20 })
    for (const side of [-1, 1]) s.pipe(at(x, -6.8, side * (z - radius + 0.6)), at(x, UNDERSIDE, side * 9), r * 0.85, YELLOW, { sides: 20 })
  }
  for (const side of [-1, 1]) for (const [a, b] of [[40, 13.5], [-40, -13.5]]) s.pipe(at(a - Math.sign(a) * 5, -7.5, side * 26), at(b, -7.5, side * 26), 0.8, YELLOW, { sides: 16 })
}

function deckBox(s) {
  s.block([-HALF_LONG, UNDERSIDE + 0.8, -HALF_WIDE], [HALF_LONG, MAIN_DECK, HALF_WIDE], WHITE)
  s.block([-HALF_LONG - 0.06, MAIN_DECK - 1.1, -HALF_WIDE - 0.06], [HALF_LONG + 0.06, MAIN_DECK - 0.3, HALF_WIDE + 0.06], ORANGE)
  s.box(0, MAIN_DECK + 0.02, 0, 2 * HALF_LONG - 0.4, 0.06, 2 * HALF_WIDE - 0.4, DECK)
  for (let x = -42; x <= 42; x += 4) s.beam(at(x, UNDERSIDE + 0.4, -HALF_WIDE), at(x, UNDERSIDE + 0.4, HALF_WIDE), 0.4, 0.8, GREY)
  for (let z = -34; z <= 34; z += 8.5) s.beam(at(-HALF_LONG, UNDERSIDE + 0.25, z), at(HALF_LONG, UNDERSIDE + 0.25, z), 0.6, 1.1, GREY)
  for (const side of [-1, 1]) {
    const z = side * HALF_WIDE
    for (let x = -42; x <= 42; x += 3) s.beam(at(x, UNDERSIDE + 0.9, z), at(x, MAIN_DECK - 1.2, z), 0.24, 0.24, WHITE)
    for (let i = 0; i < 9; i++) {
      const x = -36 + 9 * i + 2 * chance(i + side)
      if (i % 3 === 0) {
        s.box(x, 15.4, z, 1.1, 2.2, 0.16, DARK)
        s.box(x, 14.2, z + side * 0.8, 3.4, 0.1, 1.6, GREY)
        s.handrail([at(x - 1.7, 14.25, z), at(x - 1.7, 14.25, z + side * 1.6), at(x + 1.7, 14.25, z + side * 1.6), at(x + 1.7, 14.25, z)])
      } else {
        s.box(x, 16.6, z, 2.6, 1.7, 0.3, DARK)
        for (let k = 0; k < 6; k++) s.box(x, 15.95 + 0.27 * k, z + side * 0.17, 2.4, 0.05, 0.12, GREY)
      }
    }
    for (const [y, r, hex] of [[17.9, 0.22, RED], [18.35, 0.12, GREY], [14.6, 0.16, BLUE]]) s.pipe(at(-43, y, z + side * 0.55), at(43, y, z + side * 0.55), r, hex)
  }
  for (const end of [-1, 1]) for (let z = -35; z <= 35; z += 3) s.beam(at(end * HALF_LONG, UNDERSIDE + 0.9, z), at(end * HALF_LONG, MAIN_DECK - 1.2, z), 0.24, 0.24, WHITE)
  const L = HALF_LONG + 1.4, W = HALF_WIDE + 1.4
  for (const [a, b, wide] of [[at(-L, 0, W - 0.7), at(L, 0, W - 0.7), 0], [at(-L, 0, 0.7 - W), at(L, 0, 0.7 - W), 0], [at(L - 0.7, 0, -W), at(L - 0.7, 0, W), 0], [at(0.7 - L, 0, -W), at(0.7 - L, 0, W), 0]]) s.beam(a.setY(MAIN_DECK + wide), b.setY(MAIN_DECK + wide), 1.4, 0.16, GREY, { capped: true })
  s.handrail([at(-L, MAIN_DECK + 0.08, -W), at(L, MAIN_DECK + 0.08, -W), at(L, MAIN_DECK + 0.08, W), at(-L, MAIN_DECK + 0.08, W)], undefined, true)
  for (let x = -40; x <= 40; x += 5) for (const side of [-1, 1]) s.beam(at(x, MAIN_DECK - 1.5, side * HALF_WIDE), at(x, MAIN_DECK - 0.1, side * (W - 0.1)), 0.14, 0.14, GREY)
}

function quarters(s) {
  const from = 25, to = 42, half = 25
  s.block([from, MAIN_DECK, -half], [to, ROOF - 0.4, half], WHITE)
  for (let floor = 0; floor < 4; floor++) {
    const y = MAIN_DECK + 3.3 * floor
    if (floor) s.block([from - 0.08, y - 0.14, -half - 0.08], [to + 0.08, y + 0.14, half + 0.08], GREY)
    for (let z = -23; z <= 23; z += 2.3) for (const [x, way] of [[to, 1], [from, -1]]) {
      s.box(x, y + 1.9, z, 0.14, 1.15, 1.3, DARK)
      s.box(x + 0.05 * way, y + 1.9, z, 0.12, 0.95, 1.1, GLAZING, GLASS)
    }
    for (let x = from + 2; x < to - 1; x += 2.6) for (const side of [-1, 1]) {
      s.box(x, y + 1.9, side * half, 1.3, 1.15, 0.14, DARK)
      s.box(x, y + 1.9, side * (half + 0.05), 1.1, 0.95, 0.12, GLAZING, GLASS)
    }
    if (floor) for (const side of [-1, 1]) {
      s.box((from + to) / 2, y, side * (half + 1), to - from, 0.1, 2, GREY)
      s.handrail([at(from, y + 0.05, side * (half + 2)), at(to, y + 0.05, side * (half + 2))])
      const run = floor % 2 ? [from + 2, to - 4] : [to - 4, from + 2]
      s.stairs(at(run[0], y - 3.3, side * (half + 1.4)), at(run[1], y, side * (half + 1.4)), 0.9)
    }
  }
  s.box((from + to) / 2, ROOF - 0.3, 0, to - from + 1, 0.25, 2 * half + 1, GREY)
  s.handrail([at(from - 0.4, ROOF - 0.15, -half - 0.4), at(from - 0.4, ROOF - 0.15, half + 0.4), at(to + 0.4, ROOF - 0.15, half + 0.4), at(to + 0.4, ROOF - 0.15, 14)])
  const bridge = 9
  s.block([32, ROOF - 0.2, -bridge], [44, ROOF + 3.8, bridge], WHITE)
  s.block([31.6, ROOF + 3.8, -bridge - 0.5], [44.8, ROOF + 4.15, bridge + 0.5], GREY)
  for (let z = -8.4; z <= 8.4; z += 1.4) s.box(44, ROOF + 2.1, z, 0.16, 1.5, 1.2, GLAZING, GLASS)
  for (let x = 33; x <= 43.2; x += 1.45) for (const side of [-1, 1]) s.box(x, ROOF + 2.1, side * bridge, 1.2, 1.5, 0.16, GLAZING, GLASS)
  s.box(41.5, ROOF + 0.02, 11.6, 6.4, 0.16, 5.2, GREY)
  s.handrail([at(38.3, ROOF + 0.1, 14.2), at(44.7, ROOF + 0.1, 14.2), at(44.7, ROOF + 0.1, 9)])
  s.handrail([at(31.8, ROOF + 4.15, -bridge - 0.3), at(44.6, ROOF + 4.15, -bridge - 0.3), at(44.6, ROOF + 4.15, bridge + 0.3), at(31.8, ROOF + 4.15, bridge + 0.3)], undefined, true)
  for (const [x, z, r] of [[36, -5.8, 1.5], [37.5, 6.6, 1.1], [41.5, 5.6, 0.7]]) {
    s.pipe(at(x, ROOF + 4, z), at(x, ROOF + 5, z), 0.35, GREY)
    s.ball(at(x, ROOF + 5 + r * 0.85, z), r, WHITE)
  }
  s.lattice(at(37, ROOF + 4.1, 0), at(37, ROOF + 19, 0), 1.3, 0.5, 9, ORANGE, { chord: 0.12, brace: 0.06, colourAt: f => Math.floor(f * 5) % 2 ? WHITE : ORANGE })
  for (const [dx, dz, y] of [[1.4, 0.6, 13], [-1.2, -0.8, 11], [0.4, -1.5, 15]]) {
    s.beam(at(37, ROOF + y, 0), at(37 + dx, ROOF + y, dz), 0.06, 0.06, GREY)
    s.pipe(at(37 + dx, ROOF + y, dz), at(37 + dx, ROOF + y + 3.4, dz), 0.03, WHITE, { sides: 5 })
  }
}

function helideck(s) {
  const c = at(53, 38.6, -16), r = 12.2, rim = (radius, y = 0, turn = 0) => Array.from({ length: 8 }, (_, i) => at(c.x + radius * Math.cos((i + 0.5) * Math.PI / 4 + turn), c.y + y, c.z + radius * Math.sin((i + 0.5) * Math.PI / 4 + turn)))
  const top = rim(r), under = rim(r, -0.5), net = rim(r + 1.6, 0.05)
  top.forEach((p, i) => {
    const j = (i + 1) % 8, up = (a, y) => at(a.x, a.y + y, a.z)
    s.face(c, top[j], p, p.clone().lerp(c, 0.5), GREEN)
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
  for (const x of [x0, -5, 3, x1]) for (const z of [-half, half]) s.beam(at(x, MAIN_DECK, z), at(x, f - 0.6, z), 0.9, 0.9, YELLOW)
  for (const z of [-half, half]) for (const [a, b] of [[x0, -5], [-5, 3], [3, x1]]) {
    s.beam(at(a, MAIN_DECK, z), at(b, f - 0.6, z), 0.4, 0.4, YELLOW)
    s.beam(at(b, MAIN_DECK, z), at(a, f - 0.6, z), 0.4, 0.4, YELLOW)
  }
  for (const x of [x0, x1]) for (const [a, b] of [[-half, 0], [0, half]]) {
    s.beam(at(x, MAIN_DECK, a), at(x, f - 0.6, b), 0.4, 0.4, YELLOW)
    s.beam(at(x, MAIN_DECK, b), at(x, f - 0.6, a), 0.4, 0.4, YELLOW)
  }
  s.block([x0 - 0.5, f - 0.8, -half - 0.5], [x1 + 0.5, f, half + 0.5], GREY)
  s.handrail([at(x0, f, -half), at(x1, f, -half), at(x1, f, half), at(x0, f, half)], undefined, true)
  for (const [y, h] of [[24, 3.4]]) for (const z of [-5, 5]) s.block([-6, y - h, z - 1.8], [4, y + h, z + 1.8], z > 0 ? BLUE : DARK)
  const mid = -1, foot = 6.4
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let k = -6; k <= 6; k += 1) {
    const edge = foot + 0.35, x = mid + (dx ? dx * edge : k), z = dz ? dz * edge : k
    if (!(dx === -1 && Math.abs(k) < 2.5)) s.box(x, f + 4.2, z, dx ? 0.12 : 0.98, 8.4, dx ? 0.98 : 0.12, k % 2 ? 0xc2c8c8 : 0xb3babb)
  }
  s.lattice(at(mid, f, 0), at(mid, CROWN - 4, 0), 2 * foot, 4.2, 13, WHITE, { chord: 0.42, brace: 0.2, crossed: true, colourAt: g => g > 0.92 || g > 0.42 && g < 0.5 ? ORANGE : 0xbfc5c6 })
  s.block([mid - 2.9, CROWN - 4, -2.9], [mid + 2.9, CROWN - 3.6, 2.9], GREY)
  s.handrail([at(mid - 2.9, CROWN - 3.6, -2.9), at(mid + 2.9, CROWN - 3.6, -2.9), at(mid + 2.9, CROWN - 3.6, 2.9), at(mid - 2.9, CROWN - 3.6, 2.9)], undefined, true)
  s.lattice(at(mid, CROWN - 3.6, 0), at(mid, CROWN, 0), 3, 1.8, 2, ORANGE, { chord: 0.2, brace: 0.12 })
  for (const z of [-0.8, 0, 0.8]) s.pipe(at(mid - 0.12, CROWN - 2.4, z), at(mid + 0.12, CROWN - 2.4, z), 0.9, DARK, { sides: 18, capped: true })
  const monkey = f + 26
  s.box(mid - 1.6, monkey, 0, 3, 0.12, 8, GREY)
  s.handrail([at(mid - 3, monkey, -4), at(mid - 3, monkey, 4)])
  for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) s.pipe(at(mid + 1.2 + 0.32 * j, f, -3.4 + 0.3 * i), at(mid + 1.0 + 0.32 * j, monkey + 1.6, -3.2 + 0.3 * i), 0.08, PIPE, { sides: 5 })
  s.ladder(at(mid - foot + 0.4, f + 8.6, foot - 1.2), at(mid - 2.3, CROWN - 4, 2.2), at(-1, 0, 0))
  s.block([x1 - 4.4, f, -half + 0.6], [x1 - 0.4, f + 3.4, -half + 6.6], WHITE)
  for (let k = 0; k < 4; k++) s.box(x1 - 4.4, f + 2, -half + 1.6 + 1.3 * k, 0.14, 1.3, 1.1, GLAZING, GLASS)
  s.block([x1 - 5, f, 5], [x1 - 0.6, f + 3.2, 11], BLUE)
  s.pipe(at(x1 - 2.8, f + 1.6, 6), at(x1 - 2.8, f + 1.6, 10), 1.15, DARK, { sides: 20, capped: true })
  for (const side of [-1, 1]) s.stairs(at(x0 - 1, MAIN_DECK, side * (half - 6)), at(x0 - 1, f, side * half), 1.1)
  s.pipe(at(mid, -DRAUGHT, 0), at(mid, UNDERSIDE + 2, 0), 0.55, GREY, { sides: 14 })
  for (const [dx, dz] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) s.pipe(at(mid + dx, -DRAUGHT, dz), at(mid + dx, UNDERSIDE + 1, dz), 0.1, YELLOW, { sides: 6 })
}

function pipeRacks(s) {
  for (const [z0, long, rows, r, hex] of [[-9.5, 13, 5, 0.16, PIPE], [-4.4, 12, 4, 0.24, 0x5b4335], [4.6, 13, 5, 0.16, PIPE], [9.6, 12, 4, 0.27, 0x47525a]]) {
    const across = 4.4
    for (const x of [-20, -26, -32]) {
      s.beam(at(x, MAIN_DECK + 1, z0 - across / 2), at(x, MAIN_DECK + 1, z0 + across / 2), 0.4, 0.4, YELLOW)
      for (const side of [-1, 1]) s.beam(at(x, MAIN_DECK, z0 + side * (across / 2)), at(x, MAIN_DECK + 3.4, z0 + side * (across / 2)), 0.26, 0.26, YELLOW)
    }
    for (let row = 0; row < rows; row++) for (let k = 0; k < Math.floor(across / (2 * r)) - 1; k++) {
      const slip = 0.5 * chance(k * 7 + row * 31 + z0), y = MAIN_DECK + 1.2 + r + row * r * 1.78, z = z0 - across / 2 + 0.2 + r + 2 * r * k + (row % 2 ? r : 0)
      s.pipe(at(-26 - long / 2 - slip, y, z), at(-26 + long / 2 - slip, y, z), r, hex, { sides: 7, capped: true })
    }
  }
  s.beam(at(-36, MAIN_DECK + 1.6, 0), at(-14, DRILL_FLOOR - 1, 0), 2.2, 0.3, YELLOW, { capped: true })
  for (const side of [-1, 1]) s.beam(at(-36, MAIN_DECK + 2, side * 1.1), at(-14, DRILL_FLOOR - 0.6, side * 1.1), 0.2, 0.7, YELLOW)
  for (let i = 0; i < 4; i++) s.beam(at(-34 + 5 * i, MAIN_DECK, 0), at(-34 + 5 * i, MAIN_DECK + 2 + 1.9 * i, 0), 1.6, 0.3, YELLOW)
}

function machinery(s) {
  const module = (x, z, long, wide, tall, hex, y = MAIN_DECK) => {
    s.block([x - long / 2, y, z - wide / 2], [x + long / 2, y + tall, z + wide / 2], hex)
    for (let k = x - long / 2 + 0.6; k < x + long / 2; k += 1.2) for (const side of [-1, 1]) s.beam(at(k, y + 0.1, z + side * wide / 2), at(k, y + tall - 0.1, z + side * wide / 2), 0.1, 0.1, hex)
    s.handrail([at(x - long / 2, y + tall, z - wide / 2), at(x + long / 2, y + tall, z - wide / 2), at(x + long / 2, y + tall, z + wide / 2), at(x - long / 2, y + tall, z + wide / 2)], undefined, true)
  }
  module(12, -26, 18, 12, 6, 0xb9bfbd)
  module(14, 26, 14, 12, 5, 0xb9bfbd)
  module(-28, 27, 22, 11, 7, WHITE)
  module(-30, -26, 16, 11, 5.4, 0xb9bfbd)
  module(-41, 0, 5, 16, 4, WHITE)
  for (let i = 0; i < 6; i++) {
    const x = -36 + 3.1 * i
    s.pipe(at(x, MAIN_DECK + 7, 27), at(x, MAIN_DECK + 15.5, 27), 0.55, GREY, { sides: 14 })
    s.pipe(at(x, MAIN_DECK + 9, 27), at(x, MAIN_DECK + 12.5, 27), 0.85, GREY, { sides: 14, capped: true })
    s.pipe(at(x, MAIN_DECK + 15.5, 27), at(x - 0.9, MAIN_DECK + 16.6, 27), 0.55, DARK, { sides: 14 })
  }
  for (let i = 0; i < 5; i++) for (const row of [0, 1]) {
    const x = 5 + 3.6 * i, z = -28.4 + 4.6 * row, y = MAIN_DECK + 6
    s.pipe(at(x, y + 1, z), at(x, y + 6, z), 1.45, WHITE, { sides: 18, capped: true })
    s.ball(at(x, y + 6, z), 1.45, WHITE, { squash: 0.45, rows: 8 })
    s.pipe(at(x, y + 1, z), at(x, y - 0.4, z), 1.45, WHITE, { sides: 18, end: 0.35 })
    for (const a of [0.8, 2.4, 4, 5.5]) s.beam(at(x + 1.3 * Math.cos(a), y, z + 1.3 * Math.sin(a)), at(x + 1.3 * Math.cos(a), y + 1.6, z + 1.3 * Math.sin(a)), 0.14, 0.14, GREY)
  }
  for (const [i, hex] of [BLUE, ORANGE, 0x2c6b4a, WHITE, ORANGE, BLUE, 0x8a8f3a].entries()) {
    const x = -14 + 6.4 * (i % 4), z = (i < 4 ? 17.5 : -17.6), turned = chance(i) > 0.6
    s.box(x, MAIN_DECK + 1.35, z, turned ? 2.5 : 6, 2.6, 2.5, hex)
    for (let k = -2.6; k <= 2.6; k += 0.4) if (!turned) for (const side of [-1, 1]) s.box(x + k, MAIN_DECK + 1.35, z + side * 1.27, 0.16, 2.3, 0.08, hex)
  }
  for (const [z, r, hex, y] of [[13.6, 0.3, RED, 1.2], [14.4, 0.2, GREY, 1.2], [14.95, 0.2, BLUE, 1.2], [-14, 0.36, GREY, 1.4], [-14.9, 0.2, YELLOW, 1.2], [-15.4, 0.14, 0x2c6b4a, 1.2]]) {
    s.run([at(-38, MAIN_DECK + y, z), at(20, MAIN_DECK + y, z), at(20, MAIN_DECK + 4.6, z), at(25, MAIN_DECK + 4.6, z)], r, hex, { sides: 10 })
    for (let x = -36; x < 20; x += 6) s.beam(at(x, MAIN_DECK, z), at(x, MAIN_DECK + y, z), 0.14, 0.3, GREY)
  }
  for (let i = 0; i < 8; i++) s.box(-38 + 1.5 * chance(i + 50), MAIN_DECK + 0.6, -14 + 3.7 * i, 1.4, 1.2, 1.4, [YELLOW, WHITE, BLUE, ORANGE][i % 4])
}

function lifeboats(s) {
  for (const [x, side] of [[31, 1], [40, 1], [-22, 1], [31, -1], [-12, -1], [-22, -1]]) {
    const z = side * (HALF_WIDE + 3.4), y = MAIN_DECK + 1.4
    s.ball(at(x, y, z), 1.55, ORANGE, { rows: 10, sides: 18 })
    s.pipe(at(x - 2.7, y, z), at(x + 2.7, y, z), 1.55, ORANGE, { sides: 18 })
    for (const end of [-1, 1]) s.ball(at(x + 2.7 * end, y, z), 1.55, ORANGE, { rows: 8, sides: 14 })
    s.box(x - 2.2, y + 1.6, z, 1.3, 0.9, 1.1, ORANGE)
    s.box(x - 1.56, y + 1.7, z, 0.06, 0.4, 0.9, GLAZING, GLASS)
    s.box(x, y - 0.15, z, 8.2, 0.16, 3.2, 0xe8e6de)
    for (const dx of [-2.6, 2.6]) {
      s.run([at(x + dx, MAIN_DECK, side * HALF_WIDE), at(x + dx, y + 3.6, side * (HALF_WIDE + 0.6)), at(x + dx, y + 4.2, z)], 0.17, YELLOW)
      s.pipe(at(x + dx, y + 4.2, z), at(x + dx, y + 1.4, z), 0.03, DARK, { sides: 4 })
    }
  }
}

function flareBoom(s) {
  const root = at(-HALF_LONG + 1, MAIN_DECK + 2, -HALF_WIDE + 3), tip = FLARE.clone().add(at(0.6, -1.6, 0.6))
  s.lattice(root, tip, 3, 1.2, 12, YELLOW, { chord: 0.2, brace: 0.1 })
  for (const d of [-0.35, 0, 0.35]) s.pipe(root.clone().add(at(d, 0.2, -d)), tip.clone().add(at(d, 0.2, -d)), 0.11, GREY, { sides: 7 })
  s.pipe(tip, FLARE, 0.3, DARK, { sides: 12, end: 0.5 })
  const post = root.clone().add(at(3, 15, 3))
  s.beam(at(post.x, MAIN_DECK, post.z), post, 0.5, 0.5, YELLOW)
  for (const f of [0.5, 0.94]) s.pipe(post, root.clone().lerp(tip, f), 0.04, DARK, { sides: 4 })
}

export const CRANES = [{ at: at(2, 0, HALF_WIDE - 3.4), rest: 2.4, sweep: 0.5, reach: 40 }, { at: at(-9, 0, 3.4 - HALF_WIDE), rest: -2.5, sweep: 0.35, reach: 36 }]
const CRANE_BASE = MAIN_DECK + 14
export const HOOK_FROM = reach => at(1.4 + reach * Math.cos(0.72), CRANE_BASE + 1.6 + reach * Math.sin(0.72), 0)

function craneTop(reach) {
  const s = new Steel(), base = CRANE_BASE, foot = at(1.4, base + 1.6, 0), head = HOOK_FROM(reach), mast = at(-2.4, base + 9.5, 0)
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
  s.lattice(foot, head, 1.9, 1.1, 22, ORANGE, { chord: 0.16, brace: 0.08, colourAt: f => f > 0.86 ? WHITE : ORANGE })
  s.pipe(at(head.x, head.y, -0.6), at(head.x, head.y, 0.6), 0.6, DARK, { sides: 14, capped: true })
  return s.geometry()
}

function hook(drop) {
  const s = new Steel()
  for (const z of [-0.2, 0.2]) s.pipe(at(0, 0, z), at(0, -drop, z), 0.035, DARK, { sides: 4 })
  s.box(0, -drop - 0.5, 0, 0.7, 1.1, 0.8, YELLOW)
  const curve = Array.from({ length: 9 }, (_, i) => at(0.45 * Math.sin(i * 0.52), -drop - 1.65 - 0.45 * Math.cos(i * 0.52) + 0.1, 0))
  s.pipe(at(0, -drop - 1, 0), at(0, -drop - 1.4, 0), 0.09, DARK)
  s.run(curve, 0.1, DARK, { sides: 6 })
  return s.geometry()
}

function travellingBlock() {
  const s = new Steel()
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

export function buildPlatform(material) {
  const s = new Steel(), group = new THREE.Group()
  for (const part of [hull, deckBox, quarters, helideck, drillFloor, pipeRacks, machinery, lifeboats, flareBoom, lampPosts]) part(s)
  for (const { at: { x, z } } of CRANES) {
    s.pipe(at(x, UNDERSIDE + 1, z), at(x, CRANE_BASE - 0.4, z), 1.7, YELLOW, { sides: 24 })
    s.ladder(at(x - 2, MAIN_DECK, z), at(x - 2, CRANE_BASE, z), at(-1, 0, 0))
    s.pipe(at(x, CRANE_BASE - 1.3, z), at(x, CRANE_BASE - 1.1, z), 3.1, GREY, { sides: 20, capped: true })
  }
  const mesh = geometry => Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, frustumCulled: false })
  group.add(mesh(s.geometry()))
  const cranes = CRANES.map(({ at: { x, z }, reach }) => {
    const top = new THREE.Group(), line = new THREE.Group()
    top.position.set(x, 0, z)
    line.position.copy(HOOK_FROM(reach))
    line.add(mesh(hook(23)))
    top.add(mesh(craneTop(reach)), line)
    group.add(top)
    return { top, line }
  })
  const block = mesh(travellingBlock())
  block.position.set(-1, DRILL_FLOOR + 32, 0)
  group.add(block)
  const lamps = []
  const lamp = (x, y, z, colour = 0xffdfae, size = 1) => lamps.push({ x, y, z, colour, size })
  for (let x = -40; x <= 40; x += 10) for (const side of [-1, 1]) lamp(x, MAIN_DECK - 1.6, side * (HALF_WIDE + 0.5), 0xffd9a0, 0.8)
  for (let y = DRILL_FLOOR + 9; y < CROWN - 5; y += 8) for (const side of [-1, 1]) lamp(-1 + side * (6.2 - 4.1 * (y - DRILL_FLOOR) / 51), y, side * (6.2 - 4.1 * (y - DRILL_FLOOR) / 51), 0xfff1d6, 1.1)
  for (const [x, z] of FLOOR_LAMPS) lamp(x, DRILL_FLOOR + 5, z, 0xfff1d6, 1.6)
  for (const [x, z] of DECK_LAMPS) lamp(x, MAIN_DECK + 8, z, 0xffe2b4, 1.5)
  for (let i = 0; i < 16; i++) lamp(53 + 12.4 * Math.cos(i * Math.PI / 8), 38.9, -16 + 12.4 * Math.sin(i * Math.PI / 8), 0x7dffb0, 0.55)
  lamp(-1, CROWN + 0.8, 0, 0xff2a18, 1.9)
  lamp(37, ROOF + 19.4, 0, 0xff2a18, 1.4)
  return { group, cranes, block, lamps }
}
