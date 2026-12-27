import * as THREE from 'three'
import { WALL, floodlight, wall } from './fittings.js'
import { DARK, HAZE, LAMP, PALE, RED, SOOT, STEEL, WHITE, YELLOW } from './flattop-hull.js'
import { loft, steps } from './loft.js'
import { DECK } from './flattop-plan.js'
import { CANVAS, DECK as FLOOR, GELCOAT, GLASS, GRATING, LIT, METAL, PAINT, RUBBER, Steel, at, chance } from './steel.js'

const X = at(1, 0, 0), Y = at(0, 1, 0), Z = at(0, 0, 1), HERE = at(0, 0, 0), RAILS = 0x9da4a5
const BASE = { x0: -68, x1: -42.4, z0: 25, z1: 33.2, y0: DECK, y1: 27.4 }
const ROOM = 7
const LEVELS = [
  { x0: -69.4, x1: -41.6, z0: 23.8, z1: 34, y0: 27.4, y1: 30.2, deck: [1.2, 0.2] },
  { x0: -67.6, x1: -40.4, z0: 23.4, z1: 34, y0: 30.2, y1: 33, deck: [1.3, 1.2], panes: 9 },
  { x0: -66.2, x1: -40, z0: 23.2, z1: 33.8, y0: 33, y1: 35.8, deck: [1.3, 1.2], panes: 9, room: ROOM },
  { x0: -58, x1: -40.6, z0: 23, z1: 33, y0: 35.8, y1: 38.6, deck: [1.3, 1.2], panes: 8 },
]
export const ROOF = 38.6
const MAST = at(-54, 0, 28.6), AFT_MAST = at(-77, 0, 30.6)

const corners = ({ x0, x1, z0, z1, y0 }) => {
  const long = x1 - x0, wide = z1 - z0
  return { port: [at(x1, y0, z0), X.clone().negate(), long], front: [at(x1, y0, z1), Z.clone().negate(), wide], starboard: [at(x0, y0, z1), X.clone(), long], back: [at(x0, y0, z0), Z.clone(), wide] }
}

function mouldLevel(s, level) {
  const { x0, x1, z0, z1, y0, y1, deck, room } = level
  s.use(PAINT, 0.32).block([x0, y0, z0], [x1 - (room ?? 0), y1, z1], HAZE)
  if (!deck) return
  const [port, fore] = deck
  s.use(PAINT, 0.4).block([x0, y0 - 0.16, z0 - port], [x1 + fore, y0, z1 + 0.6], HAZE)
  s.use(FLOOR, 0.3).block([x0 + 0.05, y0, z0 - port + 0.05], [x1 + fore - 0.05, y0 + 0.012, z1 + 0.55], 0x4d5557)
  s.use(PAINT, 0.35).block([x0, y0, z0 - port - 0.03], [x1 + fore, y0 + 1.05, z0 - port + 0.03], HAZE)
  s.block([x1 + fore - 0.03, y0, z0 - port], [x1 + fore + 0.03, y0 + 1.05, z1 + 0.6], HAZE)
  for (let x = x0 + 1; x < x1; x += 2.2) s.beam(at(x, y0 - 1.1, z0 + 0.02), at(x, y0 - 0.12, z0 - port + 0.1), 0.06, 0.16, HAZE)
}

function windows(fine, level, face, count, from, to, isOpen = () => false) {
  const [origin, along, long] = corners(level)[face], w = wall(fine, null, origin, along, long, level.y1 - level.y0), pitch = (to - from) / count, wide = pitch - 0.16, low = 1.12, high = 2.32
  for (let k = 0; k < count; k++) {
    const u = from + pitch * (k + 0.5), s = w.near(u)
    s.use(PAINT, 0.2)
    for (const e of [-1, 1]) {
      w.slab(s, u + e * wide / 2 - 0.05, low - 0.06, u + e * wide / 2 + 0.05, high + 0.06, 0, 0.09, DARK)
      w.slab(s, u - wide / 2, (e < 0 ? low : high) - 0.05, u + wide / 2, (e < 0 ? low : high) + 0.05, 0, 0.09, DARK)
    }
    if (!isOpen(k)) s.use(GLASS).face(w.point(u - wide / 2, low, 0.035), w.point(u + wide / 2, low, 0.035), w.point(u + wide / 2, high, 0.035), w.point(u - wide / 2, high, 0.035), SOOT)
    s.use(RUBBER).beam(w.point(u - wide * 0.42, low + 0.03, 0.1), w.point(u + wide * 0.36, low + 0.07, 0.08), 0.025, 0.02, SOOT)
    s.pipe(w.point(u + wide * 0.36, low - 0.12, 0.05), w.point(u + wide * 0.36, low + 0.07, 0.1), 0.02, SOOT, { sides: 6 })
    w.slab(s, u - wide / 2, high + 0.1, u + wide / 2, high + 0.15, 0, 0.32, HAZE)
  }
}

const PANES = { low: 1.12, high: 2.32 }
function openWall(s, clear, level, face, ends, count, from, to) {
  const [origin, along, long] = corners(level)[face], w = wall({ near: () => s }, null, origin, along, long, level.y1 - level.y0), pitch = (to - from) / count, wide = pitch - 0.16, { low, high } = PANES
  const gaps = Array.from({ length: count }, (_, k) => from + pitch * (k + 0.5)).filter(u => u > ends[0] && u < ends[1]), edges = [ends[0], ...gaps.flatMap(u => [u - wide / 2, u + wide / 2]), ends[1]]
  s.use(PAINT, 0.25)
  for (const [d0, d1, hex, finish] of [[-0.07, 0, HAZE, PAINT], [-0.13, -0.07, INNER, GELCOAT]]) {
    s.use(finish, 0.25)
    w.slab(s, ends[0], 0, ends[1], low, d0, d1, hex)
    w.slab(s, ends[0], high, ends[1], w.tall, d0, d1, hex)
    for (let k = 0; k < edges.length; k += 2) w.slab(s, edges[k], low, edges[k + 1], high, d0, d1, hex)
  }
  for (const u of gaps) clear.face(w.point(u - wide / 2, low, -0.03), w.point(u + wide / 2, low, -0.03), w.point(u + wide / 2, high, -0.03), w.point(u - wide / 2, high, -0.03), 0xffffff)
  return gaps
}

const INNER = 0xaab5ad, CONSOLE = 0x59656a, SCREEN = 0x4fa08a, LINO = 0x2d3f46, LEATHER = 0x1c1d1f
function pilothouse(s, clear, lamps) {
  const level = LEVELS[2], { x1, z0, z1, y0, y1 } = level, back = x1 - ROOM, long = level.x1 - level.x0, roof = y1 - 0.18
  openWall(s, clear, level, 'front', [0, z1 - z0], 7, 0.5, z1 - z0 - 0.5)
  openWall(s, clear, level, 'port', [0, ROOM], level.panes, 0.4, 13.6)
  openWall(s, clear, level, 'starboard', [long - ROOM, long], 4, long - 6.4, long - 0.4)
  s.use(GELCOAT, 0).block([back, y0 + 0.02, z0 + 0.1], [back + 0.05, roof, z1 - 0.1], INNER)
  s.block([back, roof - 0.02, z0 + 0.1], [x1 - 0.1, roof + 0.02, z1 - 0.1], 0xb9bfb6)
  s.use(FLOOR, 0.15).block([back, y0 + 0.012, z0 + 0.1], [x1 - 0.1, y0 + 0.04, z1 - 0.1], LINO)
  s.use(GELCOAT, 0)
  for (let z = z0 + 0.9; z < z1 - 0.5; z += 1.55) s.block([back, roof - 0.16, z - 0.05], [x1 - 0.13, roof, z + 0.05], 0xa7aea5)
  for (const [z, r, hex] of [[24.2, 0.05, 0xb9bfb6], [24.4, 0.03, 0x8d2a20], [32.6, 0.06, 0xb9bfb6], [32.35, 0.03, 0x39718a]]) s.pipe(at(back, roof - 0.22, z), at(x1 - 0.15, roof - 0.22, z), r, hex, { sides: 8 })
  for (const x of [x1 - 2.1, x1 - 4.8]) for (const z of [26.6, 30.6]) {
    s.box(x, roof - 0.2, z, 0.28, 0.09, 1.25, 0xd4d6d2)
    s.box(x, roof - 0.255, z, 0.2, 0.02, 1.15, LAMP, LIT)
    lamps.push({ x, y: roof - 0.35, z, colour: 0xf4f6ee, size: 0.12 })
  }
  const desk = (x, z, wide, deep = 0.55, tall = 1.02) => {
    s.use(GELCOAT, 0).block([x - deep / 2, y0 + 0.04, z - wide / 2], [x + deep / 2, y0 + tall - 0.14, z + wide / 2], CONSOLE)
    const slope = [at(x - deep / 2 - 0.06, y0 + tall - 0.14, z - wide / 2), at(x + deep / 2, y0 + tall + 0.05, z - wide / 2), at(x + deep / 2, y0 + tall + 0.05, z + wide / 2), at(x - deep / 2 - 0.06, y0 + tall - 0.14, z + wide / 2)]
    s.face(...slope, 0x454f53)
    s.face(slope[1], slope[1].clone().setY(y0 + tall - 0.2), slope[2].clone().setY(y0 + tall - 0.2), slope[2], CONSOLE)
    for (const z_ of [z - wide / 2, z + wide / 2]) s.face(at(x - deep / 2 - 0.06, y0 + tall - 0.14, z_), at(x + deep / 2, y0 + tall - 0.14, z_), at(x + deep / 2, y0 + tall + 0.05, z_), at(x + deep / 2, y0 + tall + 0.05, z_), CONSOLE)
    return (f, u, lift = 0.012) => at(x - deep / 2 - 0.06 + (deep + 0.06) * f, y0 + tall - 0.14 + 0.19 * f + lift, z + u)
  }
  const screen = (on, u, wide, hex = SCREEN, round = false) => {
    const p = [on(0.3, u - wide / 2), on(0.92, u - wide / 2), on(0.92, u + wide / 2), on(0.3, u + wide / 2)]
    s.use(GELCOAT, 0).beam(on(0.26, u, 0), on(0.96, u, 0), wide + 0.06, 0.02, SOOT, { capped: true })
    s.face(...p.map(q => q.add(at(0, 0.006, 0))), 0x081412, GELCOAT)
    const mark = (f, v, g, w) => s.beam(on(f, u + v * wide, 0.024), on(g, u + w * wide, 0.024), 0.004, 0.002, hex, { kind: LIT })
    if (round) {
      for (const r of [0.1, 0.2, 0.3]) steps(0, 2 * Math.PI, 28).slice(1).forEach((a, k, all) => { const c = k ? all[k - 1] : 0; mark(0.61 + r * Math.cos(c), 1.1 * r * Math.sin(c), 0.61 + r * Math.cos(a), 1.1 * r * Math.sin(a)) })
      mark(0.61, 0, 0.89, 0.12)
      return
    }
    for (let k = 0; k < 5; k++) mark(0.38 + 0.11 * k, -0.42, 0.38 + 0.11 * k, -0.42 + 0.25 + 0.55 * chance(k * 3.3 + u))
  }
  const buttons = (on, u, count, f = 0.14) => { for (let k = 0; k < count; k++) { const p = on(f, u + (k - (count - 1) / 2) * 0.055); s.use(GELCOAT, 0).pipe(p, p.clone().add(at(-0.004, 0.014, 0)), 0.014, [0xc9c9c1, RED, 0x3f8f55, YELLOW][(k * 7 + count) % 4], { sides: 8, capped: true }) } }
  const helm = desk(x1 - 1.35, 26.4, 1.15)
  screen(helm, -0.36, 0.26)
  screen(helm, 0.36, 0.26, 0x7c9fb0)
  buttons(helm, -0.36, 5)
  buttons(helm, 0.36, 5)
  s.use(METAL, 0).pipe(at(x1 - 1.55, y0 + 0.98, 26.4), at(x1 - 1.74, y0 + 1.16, 26.4), 0.035, STEEL, { sides: 10 })
  const lee = desk(x1 - 1.35, 28.1, 1.3)
  screen(lee, -0.3, 0.42)
  buttons(lee, -0.3, 6)
  for (const e of [0.2, 0.42]) { const p = lee(0.55, e); s.use(METAL, 0).pipe(p, p.clone().add(at(-0.05, 0.17, 0)), 0.012, STEEL, { sides: 6 }); s.ball(p.clone().add(at(-0.05, 0.18, 0)), 0.032, SOOT, { rows: 6, sides: 10 }) }
  const radar = desk(x1 - 1.5, 30.6, 0.95, 0.8, 1.08)
  screen(radar, 0, 0.62, 0x4b8f5d, true)
  buttons(radar, 0, 9, 0.1)
  const chart = desk(back + 0.7, 28, 2, 1, 0.98)
  s.use(CANVAS).face(chart(0.1, -0.8), chart(0.95, -0.8), chart(0.95, 0.7), chart(0.1, 0.7), 0xcfd3c4)
  for (const [z, wide] of [[25, 0.9], [31.6, 1.2]]) {
    s.use(GELCOAT, 0).block([back + 0.05, y0 + 0.9, z - wide / 2], [back + 0.32, y0 + 2.1, z + wide / 2], CONSOLE)
    for (let k = 0; k < 8; k++) s.box(back + 0.33, y0 + 1.1 + 0.24 * Math.floor(k / 2), z + (k % 2 ? 0.2 : -0.2) * wide, 0.02, 0.09, 0.22, k % 3 ? 0x2a3133 : SCREEN, k % 3 ? PAINT : LIT)
  }
  for (const z of [24.35, 32.6]) {
    const x = x1 - 1.55
    s.use(METAL, 0).pipe(at(x, y0 + 0.04, z), at(x, y0 + 0.86, z), 0.055, STEEL, { sides: 12 })
    s.pipe(at(x, y0 + 0.04, z), at(x, y0 + 0.08, z), 0.27, STEEL, { sides: 18, capped: true })
    s.hoop(at(x + 0.12, y0 + 0.38, z), Y, 0.2, 0.014, STEEL, { segments: 18 })
    s.use(CANVAS).box(x, y0 + 0.92, z, 0.5, 0.12, 0.52, LEATHER)
    s.beam(at(x - 0.25, y0 + 0.96, z), at(x - 0.36, y0 + 1.62, z), 0.5, 0.1, LEATHER, { capped: true })
    for (const e of [-0.3, 0.3]) s.box(x, y0 + 1.16, z + e, 0.42, 0.05, 0.07, LEATHER)
  }
  for (const [k, z] of [24.2, 25.7, 27.2, 28.7, 30.2, 31.7].entries()) {
    const y = y0 + 2.5
    s.use(GELCOAT, 0).box(x1 - 0.24, y, z, 0.2, 0.2, k % 2 ? 0.36 : 0.22, 0x363d40)
    s.box(x1 - 0.345, y, z, 0.012, 0.13, k % 2 ? 0.3 : 0.15, k % 2 ? 0xa8351f : 0xb9c0a8, k % 2 ? LIT : PAINT)
  }
  for (const z of [25.5, 29.4]) {
    s.use(GELCOAT, 0).box(x1 - 0.2, y0 + 0.86, z, 0.1, 0.26, 0.12, 0xb7b9ad)
    s.beam(at(x1 - 0.29, y0 + 0.77, z), at(x1 - 0.29, y0 + 0.96, z), 0.05, 0.05, SOOT, { capped: true })
    s.slack(at(x1 - 0.28, y0 + 0.77, z), at(x1 - 0.2, y0 + 0.72, z + 0.1), 0.28, 0.008, SOOT, { segments: 7 })
  }
  for (let z = z0 + 0.6; z < z1 - 0.3; z += 1.9) s.pipe(at(x1 - 0.32, y0 + 1.02, z), at(x1 - 0.32, y0 + 1.02, Math.min(z + 1.9, z1 - 0.3)), 0.02, STEEL, { sides: 8, kind: METAL })
}

function steeringWheel() {
  const s = new Steel(47)
  s.use(PAINT, 0.2).hoop(at(0, 0, 0), X, 0.19, 0.017, SOOT, { segments: 30, sides: 10 })
  s.pipe(at(-0.02, 0, 0), at(0.03, 0, 0), 0.045, STEEL, { sides: 14, capped: true, kind: METAL })
  for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) s.beam(at(0, 0, 0), at(0, 0.185 * Math.sin(a), 0.185 * Math.cos(a)), 0.03, 0.014, STEEL, { kind: METAL })
  return s.geometry()
}

function wetGlass(clear, wet, time) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uWet: wet, uTime: time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uWet, uTime;
      varying vec3 vAt;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        vec2 p = vec2(vAt.x + vAt.z, vAt.y);
        float weave = 0.03 * noise(p * vec2(9.0, 5.0)), rill = noise(vec2((p.x + weave) * 26.0, p.y * 2.2 + uTime * 1.7)) * 0.65 + noise(vec2((p.x + weave) * 61.0, p.y * 5.0 + uTime * 2.6)) * 0.35;
        float sheen = smoothstep(0.62, 0.86, rill) * uWet;
        gl_FragColor = vec4(mix(vec3(0.12, 0.16, 0.16), vec3(0.72, 0.77, 0.78), smoothstep(0.66, 0.9, rill)), 0.07 + 0.30 * sheen);
      }`,
  })
  return Object.assign(new THREE.Mesh(clear.geometry(), material), { renderOrder: 3 })
}

function dressWall(fine, signs, level, face, seed, { doors = [], names = [], from = 0, to = 1 } = {}) {
  const [origin, along, long] = corners(level)[face], w = wall(fine, signs, origin, along, long, level.y1 - level.y0)
  doors.forEach((u, k) => {
    WALL.door(w, w.near(u).use(PAINT, 0.2), u, 0x7f888b, 0.22)
    if (names[k]) w.sign(names[k], u - 1.2, 1.7, 0.42)
  })
  for (let u = Math.max(1, long * from), k = 0; u < long * to - 1; u += 1.5 + 1.2 * chance(seed + k * 5.1), k++) {
    const pick = chance(seed * 3.7 + k * 2.3), s = w.near(u).use(PAINT, 0.25)
    if (doors.some(d => Math.abs(d - u) < 1.9)) continue
    if (pick < 0.28) WALL.box(w, s, u, 1.35, HAZE, 0.42)
    else if (pick < 0.44 && w.tall > 2.5) WALL.louvre(w, s, u, 1.55, 1.1, 0.8)
    else if (pick < 0.56) { s.pipe(w.point(u, 0, 0.12), w.point(u, w.tall, 0.12), 0.06, HAZE, { sides: 8 }); s.pipe(w.point(u + 0.2, 0, 0.1), w.point(u + 0.2, w.tall, 0.1), 0.035, k % 2 ? RED : PALE, { sides: 8 }) }
    else if (pick < 0.66) WALL.lamp(w, s, u, 2.05)
    else if (pick < 0.74) w.sign(['smoking', 'noise', 'intakes', 'foam'][k % 4], u, 1.6, 0.4)
  }
  w.hangSigns()
}

function radome(s, x, y, z, r, foot = 1) {
  s.use(PAINT, 0.2).pipe(at(x, y, z), at(x, y + foot, z), r * 0.55, HAZE, { sides: 18, end: r * 0.5 })
  s.use(GELCOAT).ball(at(x, y + foot + r * 0.82, z), r, WHITE, { rows: 16, sides: 28 })
  s.hoop(at(x, y + foot + r * 0.36, z), Y, r * 0.92, r * 0.035, PALE, { segments: 28 })
}

function whip(s, foot, tip) {
  s.use(PAINT, 0.2).pipe(foot, foot.clone().lerp(tip, 0.08), 0.09, DARK, { sides: 10, capped: true })
  s.pipe(foot.clone().lerp(tip, 0.08), tip, 0.04, PALE, { sides: 6, end: 0.014 })
}

function platform(s, { x0, x1, z0, z1 }, y, thick = 0.22) {
  s.use(PAINT, 0.35)
  for (const z of [z0, z1]) s.beam(at(x0, y - thick / 2, z), at(x1, y - thick / 2, z), 0.1, thick, HAZE, { capped: true })
  for (const x of [x0, x1]) s.beam(at(x, y - thick / 2, z0), at(x, y - thick / 2, z1), 0.1, thick, HAZE, { capped: true })
  const long = z1 - z0 > x1 - x0, count = Math.round((long ? z1 - z0 : x1 - x0) / 1.3)
  for (let k = 1; k < count; k++) long ? s.beam(at(x0, y - thick / 2, z0 + (z1 - z0) * k / count), at(x1, y - thick / 2, z0 + (z1 - z0) * k / count), 0.06, thick * 0.8, HAZE) : s.beam(at(x0 + (x1 - x0) * k / count, y - thick / 2, z0), at(x0 + (x1 - x0) * k / count, y - thick / 2, z1), 0.06, thick * 0.8, HAZE)
  s.use(GRATING).face(at(x0, y, z0), at(x0, y, z1), at(x1, y, z1), at(x1, y, z0), 0x757d80)
}
const railed = (fine, box, y) => fine.near((box.x0 + box.x1) / 2, y, (box.z0 + box.z1) / 2).use(PAINT, 0.2).handrail([at(box.x0, y, box.z0), at(box.x1, y, box.z0), at(box.x1, y, box.z1), at(box.x0, y, box.z1)], RAILS, true)

const YARDS = [{ y: 46.2, half: 12.4, deep: 0.8 }, { y: 50.6, half: 5.4, deep: 0.8 }, { y: 55.2, half: 10.4, deep: 0.9 }]
function mast(s, fine) {
  const { x, z } = MAST, thick = y => 1.05 - 0.6 * (y - ROOF) / 25
  s.use(PAINT, 0.35).lattice(at(x, ROOF, z), at(x, ROOF + 4.4, z), 4.6, 2.2, 2, HAZE, { chord: 0.34, brace: 0.2, crossed: true })
  s.block([x - 1.4, ROOF, z - 1.4], [x + 1.4, ROOF + 4, z + 1.4], HAZE)
  s.pipe(at(x, ROOF, z), at(x, 60, z), thick(ROOF), HAZE, { sides: 26, end: thick(60), capped: true })
  s.ladder(at(x - 1.12, ROOF + 4.4, z), at(x - 0.8, 55, z), at(-1, 0, 0))
  for (const { y, half, deep } of YARDS) {
    const box = { x0: x - deep, x1: x + deep, z0: z - half, z1: z + half }
    platform(s, box, y, 0.34)
    railed(fine, box, y)
    for (const e of [-1, 1]) {
      s.use(PAINT, 0.3).beam(at(x, y - 0.3, z + e * half * 0.72), at(x, y - half * 0.26 - 0.5, z), 0.16, 0.26, HAZE)
      for (const f of [0.35, 0.6, 0.86, 1]) {
        const w = fine.near(x, y, z + e * half * f), foot = at(x + (f * 10 % 2 > 1 ? 0.5 : -0.5), y, z + e * (half * f - 0.2))
        if (f === 0.6 && half > 9) radome(s, x + 0.1, y, foot.z, 0.72, 0.5)
        else if (f === 0.35) { w.use(PAINT, 0.2).pipe(foot, foot.clone().add(at(0, 1.9, 0)), 0.11, PALE, { sides: 10, capped: true }); w.pipe(foot.clone().add(at(0, 0.6, 0)), foot.clone().add(at(0, 1.5, 0)), 0.24, DARK, { sides: 12, capped: true }) }
        else whip(w, foot, foot.clone().add(at(0, 2.2 + 1.6 * chance(f + y), e * 0.15)))
        w.use(PAINT, 0.2).pipe(at(x, y - 0.35, foot.z), at(x, y - 1.3 - chance(f * y), foot.z), 0.05, PALE, { sides: 6, capped: true })
      }
      s.use(METAL, 0.2)
      if (half > 9) for (const f of [0.5, 0.74, 0.96]) s.slack(at(x - 0.6, y - 0.3, z + e * half * f), at(x - 5.5, ROOF + 0.3, z + e * 3.2 * f), 0.15, 0.012, 0x55595a, { segments: 5, sides: 4 })
    }
  }
  const box = { x0: x, x1: x + 4.4, z0: z - 1.8, z1: z + 1.8 }
  for (const y of [44, 48.8, 53]) {
    platform(s, { ...box, x1: x + 4.4 - (y - 44) * 0.14 }, y)
    railed(fine, { ...box, x1: x + 4.4 - (y - 44) * 0.14 }, y)
    for (const e of [-1, 1]) s.use(PAINT, 0.3).beam(at(x + 3.4, y - 0.2, z + 1.5 * e), at(x + 0.7, y - 2.4, z + 0.5 * e), 0.14, 0.14, HAZE)
  }
  s.use(PAINT, 0.2).block([x + 1.9, 48.8, z - 0.8], [x + 3.4, 50.3, z + 0.8], PALE)
  s.pipe(at(x + 2.6, 53, z), at(x + 2.6, 54.2, z), 0.7, PALE, { sides: 20, capped: true })
  const top = { x0: x - 1.6, x1: x + 1.6, z0: z - 1.6, z1: z + 1.6 }
  platform(s, top, 57.6)
  railed(fine, top, 57.6)
  s.use(PAINT, 0.2).pipe(at(x, 57.6, z), at(x, 59.4, z), 0.42, PALE, { sides: 16 })
  s.pipe(at(x, 59.4, z), at(x, 60.7, z), 0.85, PALE, { sides: 24, capped: true })
  s.pipe(at(x, 60.7, z), at(x, 61.2, z), 0.6, WHITE, { sides: 24, end: 0.3, capped: true })
  whip(s, at(x, 61.2, z), at(x, 63.6, z))
}

function aftMast(s, fine, signs) {
  const { x, z } = AFT_MAST, ring = (y, a, b) => [[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]].map(([u, v]) => at(x + u, y, z + v))
  loft(s, HERE, [[DECK, 2, 1.9], [30, 1.5, 1.4], [38.4, 1.05, 1]].map(([y, a, b]) => ring(y, a, b)), HAZE, { kind: PAINT, about: at(x, 28, z), broad: true })
  s.ladder(at(x - 2.1, DECK, z), at(x - 1.15, 38, z), at(-1, 0, 0))
  for (const [y, r] of [[30.4, 2.5], [35, 2.2], [38.4, 2.9]]) {
    const box = { x0: x - r, x1: x + r, z0: z - r, z1: z + r }
    platform(s, box, y, 0.26)
    railed(fine, box, y)
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.use(PAINT, 0.3).beam(at(x + a * r * 0.9, y - 0.2, z + b * r * 0.9), at(x + a * 1.1, y - 2.2, z + b), 0.12, 0.12, HAZE)
  }
  radome(s, x + 1.5, 35, z + 1.3, 0.75, 0.4)
  radome(s, x - 1.6, 30.4, z + 1.6, 0.8, 0.4)
  s.use(PAINT, 0.2).pipe(at(x, 38.4, z), at(x, 40.6, z), 0.5, PALE, { sides: 18, end: 0.4 })
  whip(s, at(x - 2.6, 38.4, z - 2.6), at(x - 2.6, 43, z - 2.6))
  whip(s, at(x + 2.6, 38.4, z + 2.6), at(x + 2.6, 42.4, z + 2.6))
  const w = wall(fine, signs, at(x + 2.02, DECK, z - 2), X.clone().negate(), 4, 6)
  WALL.door(w, w.near(2).use(PAINT, 0.2), 2, 0x7f888b, 0.22)
}

function airSearch() {
  const s = new Steel(41), wide = 3.75, tall = 2.1
  s.use(PAINT, 0.2)
  const spot = (u, v) => at(1.5 - 1.25 * (1 - (u / wide) ** 2) - 0.32 * (1 - (v / tall) ** 2), 1.9 + v, u)
  for (const v of steps(-tall, tall, 12)) { const span = wide * Math.sqrt(1 - Math.abs(v / tall) ** 3.4 * 0.72); s.tube(steps(-span, span, 20).map(u => spot(u, v)), 0.026, PALE, { sides: 5 }) }
  for (const u of steps(-wide, wide, 14)) { const span = tall * Math.sqrt(1 - Math.abs(u / wide) ** 3.4 * 0.72); s.tube(steps(-span, span, 8).map(v => spot(u, v)), 0.034, PALE, { sides: 5 }) }
  for (const u of [-2.2, -0.8, 0.8, 2.2]) s.beam(at(-0.3, 0.5, u * 0.35), spot(u, -0.4), 0.09, 0.09, PALE)
  for (const u of [-1, 1]) s.beam(at(0.2, 0.4, u * 0.4), at(3.1, 0.7, u * 0.18), 0.1, 0.1, PALE)
  s.block([2.9, 0.6, -0.5], [3.4, 1.5, 0.5], PALE)
  s.block([-0.7, 0, -0.7], [0.7, 0.7, 0.7], PALE)
  return s.geometry()
}

function threeD() {
  const s = new Steel(43), lean = 0.27, along = at(-Math.sin(lean), Math.cos(lean), 0), out = at(Math.cos(lean), Math.sin(lean), 0), place = (u, v, d) => at(0, 3.1, u).addScaledVector(along, v).addScaledVector(out, d)
  s.use(PAINT, 0.2).beam(place(0, -2.65, 0), place(0, 2.65, 0), 5.2, 0.34, PALE, { capped: true })
  s.face(place(-2.5, -2.5, 0.2), place(2.5, -2.5, 0.2), place(2.5, 2.5, 0.2), place(-2.5, 2.5, 0.2), 0xa79d93, CANVAS)
  for (let v = -2.4; v <= 2.4; v += 0.32) s.beam(place(-2.5, v, 0.21), place(2.5, v, 0.21), 0.025, 0.02, 0x948b82)
  for (const u of [-1.6, 0, 1.6]) for (const v of [-1.6, 1.2]) s.beam(place(u, v, -0.1), at(-1.1, 1.6, u * 0.5), 0.14, 0.14, PALE)
  s.pipe(at(-0.7, 0, 0), at(-0.7, 2.4, 0), 0.62, PALE, { sides: 20, end: 0.5, capped: true })
  return s.geometry()
}

function flag(painted) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 380, height: 200 }), g = canvas.getContext('2d')
  for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#e8e6df' : '#a3202c'; g.fillRect(0, k * 200 / 13, 380, 200 / 13 + 1) }
  g.fillStyle = '#26315c'
  g.fillRect(0, 0, 152, 200 * 7 / 13)
  g.fillStyle = '#f0efe9'
  for (let r = 0; r < 9; r++) for (let c = 0; c < (r % 2 ? 5 : 6); c++) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, d = k % 2 ? 1.9 : 4.9; g.lineTo(12.6 + 25.3 * c + (r % 2 ? 12.7 : 0) + d * Math.cos(a), 11 + 10.7 * r + d * Math.sin(a)) } g.fill() }
  const map = new THREE.CanvasTexture(canvas), time = { value: 0 }, blow = { value: 1 }
  map.colorSpace = THREE.SRGBColorSpace
  const material = Object.assign(painted(map), { side: THREE.DoubleSide, roughness: 0.85, transparent: false, polygonOffset: false }), compile = material.onBeforeCompile
  material.customProgramCacheKey = () => 'ensign'
  material.onBeforeCompile = shader => {
    compile(shader)
    Object.assign(shader.uniforms, { uTime: time, uBlow: blow })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uBlow;').replace('#include <begin_vertex>', /* glsl */`
      float f = uv.x, wave = uTime * (3.0 + 9.0 * uBlow) - f * 9.0;
      vec3 transformed = position;
      transformed.z += f * 0.42 * sin(wave + uv.y * 1.4) * (0.35 + 0.65 * uBlow);
      transformed.y -= (1.0 - uBlow) * f * 1.6 + 0.10 * f * sin(wave * 0.7);
      transformed.x *= 0.45 + 0.55 * uBlow;`)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2, 24, 8).translate(1.9, 0, 0), material)
  mesh.castShadow = true
  return { mesh, time, blow }
}

export function buildIsland(s, fine, signs, mesh, lamps, worn, painted) {
  const clear = new Steel(45)
  pilothouse(fine.near(-43, 34, 28), clear, lamps)
  s.use(PAINT, 0.35).block([BASE.x0, BASE.y0, BASE.z0], [BASE.x1, BASE.y1, BASE.z1], HAZE)
  for (const level of LEVELS) mouldLevel(s, level)
  s.block([-69, 35.8, 24.6], [-58, 37.2, 33.4], HAZE)
  s.use(FLOOR, 0.3).block([-58, ROOF, 23], [-40.6, ROOF + 0.02, 33], 0x4d5557)
  for (const [n, level] of LEVELS.entries()) {
    if (!level.panes) continue
    windows(fine, level, 'front', 7, 0.5, level.z1 - level.z0 - 0.5, () => Boolean(level.room))
    windows(fine, level, 'port', level.panes, 0.4, n === 3 ? 17 : 13.6, k => Boolean(level.room) && k < 4)
    windows(fine, level, 'starboard', 4, level.x1 - level.x0 - 6.4, level.x1 - level.x0 - 0.4, () => Boolean(level.room))
    if (n < 3) dressWall(fine, signs, level, 'port', n + 3, { doors: [15.4], from: 0.62, to: 1 })
    dressWall(fine, signs, level, 'starboard', n + 13, { doors: [4], to: 0.7 })
    dressWall(fine, signs, level, 'back', n + 23, { doors: [2] })
  }
  dressWall(fine, signs, BASE, 'port', 5, { doors: [3, 12.6], names: ['propellers', 'intakes'], to: 0.56 })
  dressWall(fine, signs, BASE, 'front', 8, { doors: [4], names: ['propellers'] })
  dressWall(fine, signs, BASE, 'starboard', 11, { doors: [6, 18], names: ['smoking', 'foam'] })
  dressWall(fine, signs, BASE, 'back', 14, { doors: [4], names: ['propellers'] })
  dressWall(fine, signs, LEVELS[0], 'port', 31, { doors: [6] })
  dressWall(fine, signs, LEVELS[0], 'starboard', 33, { doors: [8] })
  signs.put('number', at(-62.1, 23.9, BASE.z0 - 0.06), X.clone().negate(), Y, 6.3)
  signs.put('number', at(-55.4, 24, BASE.z1 + 0.06), X, Y, 6.3)
  for (const level of LEVELS) {
    const w = fine.near(level.x1, level.y0, level.z0).use(PAINT, 0.2), [port, fore] = level.deck
    w.pipe(at(level.x0, level.y0 + 1.1, level.z0 - port), at(level.x1 + fore, level.y0 + 1.1, level.z0 - port), 0.035, RAILS, { sides: 6 })
    w.handrail([at(level.x1 + fore, level.y0, level.z1 + 0.55), at(level.x0, level.y0, level.z1 + 0.55)], RAILS)
  }
  const roofRail = fine.near(-50, ROOF, 28).use(PAINT, 0.2)
  roofRail.handrail([at(-40.7, ROOF, 23.1), at(-40.7, ROOF, 32.9), at(-57.9, ROOF, 32.9), at(-57.9, ROOF, 23.1)], RAILS, true)
  roofRail.handrail([at(-58.2, 37.2, 24.7), at(-68.9, 37.2, 24.7), at(-68.9, 37.2, 33.3), at(-58.2, 37.2, 33.3)], RAILS)
  for (const [x, y, z, r, foot] of [[-61.2, 37.2, 27.2, 1.5, 0.9], [-65.6, 37.2, 30.4, 1.5, 0.9], [-61.4, 37.2, 31.6, 0.8, 0.5], [-41.9, ROOF, 24.4, 0.75, 0.5], [-41.9, ROOF, 31.6, 0.75, 0.5], [-57, ROOF, 24.4, 0.6, 0.4]]) radome(s, x, y, z, r, foot)
  for (let x = -66; x < -48; x += 3.3) floodlight(fine.near(x, 35, 23), at(x, 34.9, 22), at(0, -1, -0.55), DARK)
  for (const [k, x] of [-44, -48.2, -61, -65].entries()) {
    const w = fine.near(x, ROOF, 23), y = k < 2 ? ROOF : 37.2, z = k < 2 ? 23.3 : 24.9
    w.use(PAINT, 0.2).pipe(at(x, y, z), at(x, y + 1.3, z), 0.07, DARK, { sides: 8 })
    w.pipe(at(x, y + 1.55, z + 0.3), at(x, y + 1.55, z - 0.3), 0.3, DARK, { sides: 18, capped: true })
    w.pipe(at(x, y + 1.55, z - 0.3), at(x, y + 1.55, z - 0.32), 0.25, LAMP, { sides: 18, capped: true, kind: k % 2 ? METAL : LIT })
  }
  s.ladder(at(-69.5, DECK, 27), at(-69.5, 27.4, 27), at(-1, 0, 0))
  mast(s, fine)
  aftMast(s, fine, signs)
  const group = new THREE.Group(), air = mesh(airSearch()), three = mesh(threeD()), ensign = flag(painted), wheel = mesh(steeringWheel())
  air.position.set(AFT_MAST.x, 40.6, AFT_MAST.z)
  three.position.set(-46.6, ROOF, 28.4)
  ensign.mesh.position.set(MAST.x - 1.2, 52.4, MAST.z - 4.4)
  wheel.position.set(-41.76, 34.18, 26.4)
  wheel.rotation.z = 0.25
  wheel.rotation.order = 'ZXY'
  group.add(air, three, ensign.mesh, wheel, wetGlass(clear, worn.uWet, worn.uTime))
  return {
    group,
    turn(t, wind, bearing, rudder) {
      wheel.rotation.x = -rudder * 1.9
      air.rotation.y = -t * 0.63
      three.rotation.y = -t * 1.05
      ensign.mesh.rotation.y = bearing
      ensign.time.value = t
      ensign.blow.value = THREE.MathUtils.smoothstep(wind, 2, 14)
    },
  }
}
