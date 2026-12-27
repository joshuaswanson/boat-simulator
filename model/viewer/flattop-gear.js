import * as THREE from 'three'
import { floodlight } from './fittings.js'
import { BLUE, DARK, HAZE, LAMP, PALE, RED, SOOT, STEEL, WHITE, YELLOW } from './flattop-hull.js'
import { DECK, GALLERY, HALF, HANGAR, LIFTS, LINTEL, SHIELDS, TRANSOM, WIRES, WIRE_REACH, beside, breadth, edge } from './flattop-plan.js'
import { loft, steps } from './loft.js'
import { CANVAS, DECK as FLOOR, GELCOAT, GRATING, LIT, METAL, NET, PAINT, RUBBER, at, chance } from './steel.js'

const X = at(1, 0, 0), Y = at(0, 1, 0), HERE = at(0, 0, 0), GREEN = 0x1f6a44, BRASS = 0x8b6f35
const WALK = DECK - 1.6, OUT = 1.35
const WALKS = [[118, 64, 1], [61, 32.6, 1], [5.4, -12.4, 1], [-39.6, -93.4, 1], [-128, -150, 1], [118, 90, -1], [86, 64, -1], [60, -99.4, -1], [-133, -150, -1]]
const NETS = [[162, 119.5, 1], [162, 119.5, -1]]

function walkways(fine, lamps) {
  for (const [from, to, side] of WALKS) {
    const count = Math.max(2, Math.round((from - to) / 3.4)), xs = steps(from, to, count), spot = (x, y, d) => at(x, y, side * (edge(x, side) + d))
    xs.slice(1).forEach((b, k) => {
      const a = xs[k], mid = (a + b) / 2, s = fine.near(mid, WALK, side * edge(mid, side)).use(GRATING)
      const floor = [spot(a, WALK, -2.3), spot(b, WALK, -2.3), spot(b, WALK, OUT), spot(a, WALK, OUT)]
      s.face(...(side > 0 ? floor.reverse() : floor), 0x6f777a)
      s.use(PAINT, 0.4)
      for (const d of [0.1, OUT]) s.beam(spot(a, WALK - 0.1, d), spot(b, WALK - 0.1, d), 0.08, 0.2, HAZE)
      s.beam(spot(b, WALK - 0.1, -2.35), spot(b, WALK - 0.1, OUT), 0.09, 0.2, HAZE)
      s.beam(spot(b, GALLERY + 0.1, -2.35), spot(b, WALK - 0.15, OUT - 0.25), 0.08, 0.14, HAZE)
      s.handrail([spot(a, WALK, OUT), spot(b, WALK, OUT)], PALE)
      for (const [y, r, hex] of [[-0.35, 0.07, HAZE], [-0.52, 0.045, RED], [-0.64, 0.03, SOOT]]) s.pipe(spot(a, WALK + y, -0.35), spot(b, WALK + y, -0.35), r, hex, { sides: 7 })
      const pick = chance(mid * 1.7 + side)
      if (pick < 0.22) {
        s.use(PAINT, 0.3).box(mid, WALK + 0.55, side * (edge(mid, side) + 1.02), 0.9, 1.05, 0.4, HAZE)
        s.box(mid, WALK + 0.55, side * (edge(mid, side) + 0.8), 0.8, 0.9, 0.03, PALE)
      } else if (pick < 0.36) {
        const hub = spot(mid, WALK + 0.62, 1), axis = at(0, 0, side)
        for (const d of [-0.16, 0.16]) s.use(PAINT, 0.3).hoop(hub.clone().addScaledVector(axis, d), axis, 0.42, 0.025, RED, { segments: 18 })
        for (const d of [-0.1, 0, 0.1]) s.use(CANVAS).hoop(hub.clone().addScaledVector(axis, d), axis, 0.32, 0.055, 0xb9ad8d, { segments: 16 })
        s.use(PAINT, 0.3).pipe(hub.clone().addScaledVector(axis, -0.18), hub.clone().addScaledVector(axis, 0.18), 0.1, RED, { sides: 10, capped: true })
      }
      if (k % 5 === 2) {
        s.use(PAINT, 0.2).pipe(spot(mid, WALK + 1.1, OUT), spot(mid, WALK + 1.32, OUT), 0.07, LAMP, { sides: 10, capped: true, kind: LIT })
        lamps.push({ ...spot(mid, WALK + 1.25, OUT), colour: 0xffd9a0, size: 0.35 })
      }
    })
    for (const x of [from - 1.2, to + 1.2]) {
      const s = fine.near(x, WALK, side * edge(x, side)).use(PAINT, 0.3), foot = spot(x, WALK, 0.75), top = spot(x, DECK - 0.05, 0.02)
      for (const e of [-0.35, 0.35]) s.beam(foot.clone().add(at(e, 0, 0)), top.clone().add(at(e, 0, 0)), 0.05, 0.16, HAZE)
      for (const f of [0.17, 0.36, 0.55, 0.74, 0.93]) { const p = foot.clone().lerp(top, f); s.use(GRATING).box(p.x, p.y, p.z, 0.7, 0.03, 0.2, 0x767e81) }
    }
  }
  for (const [from, to, side] of NETS) {
    const xs = steps(from, to, Math.round((from - to) / 2.6)), spot = (x, y, d) => at(x, y, side * (edge(x, side) + d))
    xs.slice(1).forEach((b, k) => {
      const a = xs[k], s = fine.near((a + b) / 2, 19, side * edge(a, side)).use(PAINT, 0.3), top = [spot(a, DECK - 0.55, 0.05), spot(b, DECK - 0.55, 0.05), spot(b, DECK - 0.3, 1.5), spot(a, DECK - 0.3, 1.5)]
      s.pipe(top[3], top[2], 0.035, PALE, { sides: 6 })
      s.pipe(top[1], top[2], 0.035, PALE, { sides: 6 })
      s.pipe(spot(b, DECK - 1.2, -0.3), spot(b, DECK - 0.42, 0.9), 0.03, PALE, { sides: 6 })
      s.use(NET).face(...top, 0x5d6163)
      s.face(...top.toReversed(), 0x5d6163)
    })
  }
}

function rafts(fine) {
  const rows = [[108, 6, 1], [82, 6, 1], [54, 7, 1], [-44, 8, 1], [-66, 8, 1], [-131, 6, 1], [110, 5, -1], [48, 9, -1], [10, 8, -1], [-26, 8, -1], [-64, 8, -1], [-134, 6, -1]]
  for (const [from, count, side] of rows) for (let k = 0; k < count; k++) {
    const x = from - k * 1.85, lean = Math.atan2(edge(x + 1, side) - edge(x - 1, side), 2), z = side * (edge(x, side) + OUT + 0.62), along = at(Math.cos(lean), 0, side * Math.sin(lean)), centre = at(x, WALK - 0.08, z), s = fine.near(x, WALK, z)
    s.use(GELCOAT).pipe(centre.clone().addScaledVector(along, -0.68), centre.clone().addScaledVector(along, 0.68), 0.34, WHITE, { sides: 18, capped: true })
    for (const d of [-0.68, -0.02, 0.02, 0.68]) s.hoop(centre.clone().addScaledVector(along, d), along, 0.345, 0.018, 0xb4b7b3, { segments: 18, sides: 4 })
    s.use(METAL, 0.4)
    for (const d of [-0.4, 0.4]) {
      const p = centre.clone().addScaledVector(along, d)
      s.hoop(p, along, 0.35, 0.012, STEEL, { segments: 18, sides: 4 })
      s.use(PAINT, 0.4).beam(p.clone().add(at(0, -0.36, side * 0.3)), p.clone().add(at(0, -0.36, -side * 0.72)), 0.06, 0.08, HAZE, { capped: true })
      s.beam(p.clone().add(at(0, -0.36, side * 0.28)), p.clone().add(at(0, -0.95, -side * 0.72)), 0.05, 0.05, HAZE)
    }
  }
}

function shelf(s, fine, x0, x1, side, reach) {
  const inner = x => side * (breadth(x, GALLERY - 0.4) - 0.6), outer = side * (Math.max(edge(x0, side), edge(x1, side)) + reach), y = GALLERY - 0.4
  s.use(PAINT, 0.4).block([x0, y - 0.35, Math.min(inner(x0), outer)], [x1, y, Math.max(inner(x0), outer)], HAZE)
  const knee = x => [at(x, y - 0.35, outer), at(x, y - 1.1, outer), at(x, 9.5, side * (breadth(x, 9.5) - 0.05))]
  loft(s, HERE, [knee(x0), knee(x1)], HAZE, { kind: PAINT, about: at((x0 + x1) / 2, y + 2, 0), broad: true })
  for (const x of [x0, x1]) {
    const [a, b, c] = knee(x), d = at(x, y - 0.35, side * (breadth(x, 9.5) - 0.05)), four = [a, b, c, d]
    s.face(...((x === x1) === side > 0 ? four : four.reverse()), HAZE)
  }
  fine.near((x0 + x1) / 2, y, outer).use(PAINT, 0.2).handrail([at(x0, y, inner(x0)), at(x0, y, outer), at(x1, y, outer), at(x1, y, inner(x1))], PALE)
  return at((x0 + x1) / 2, y, outer - side * 2.3)
}

function phalanx(s, p, yaw) {
  const ahead = at(Math.cos(yaw), 0, -Math.sin(yaw)), across = at(Math.sin(yaw), 0, Math.cos(yaw)), spot = (a, y, z) => p.clone().addScaledVector(ahead, a).addScaledVector(across, z).add(at(0, y, 0))
  s.use(PAINT, 0.25).pipe(p, spot(0, 0.7, 0), 1.15, HAZE, { sides: 24, capped: true })
  s.pipe(spot(0, 0.7, 0), spot(0, 0.95, 0), 0.95, PALE, { sides: 24, capped: true })
  for (const e of [-1, 1]) s.beam(spot(-0.6, 1.5, e * 0.62), spot(0.55, 1.5, e * 0.62), 0.2, 1.3, PALE, { capped: true })
  s.beam(spot(-0.8, 1.75, 0), spot(0.7, 1.75, 0), 0.95, 0.8, WHITE, { capped: true })
  s.use(GELCOAT).pipe(spot(-0.15, 2.1, 0), spot(-0.15, 3.35, 0), 0.62, WHITE, { sides: 24 })
  s.ball(spot(-0.15, 3.35, 0), 0.62, WHITE, { rows: 10, sides: 24 })
  s.use(METAL, 0.2).pipe(spot(0.5, 1.55, 0), spot(1.1, 1.58, 0), 0.24, DARK, { sides: 16, capped: true })
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3, off = at(0, 0.085 * Math.sin(a), 0).addScaledVector(across, 0.085 * Math.cos(a)); s.pipe(spot(1.1, 1.58, 0).add(off), spot(2.35, 1.64, 0).add(off), 0.026, SOOT, { sides: 6, capped: true }) }
  s.hoop(spot(1.9, 1.62, 0), ahead, 0.13, 0.025, SOOT, { segments: 14 })
}

function launcher(s, p, yaw) {
  const ahead = at(Math.cos(yaw), 0, -Math.sin(yaw)), across = at(Math.sin(yaw), 0, Math.cos(yaw)), lift = ahead.clone().multiplyScalar(0.94).add(at(0, 0.34, 0)), up = across.clone().cross(lift).normalize().multiplyScalar(-1)
  if (up.y < 0) up.negate()
  s.use(PAINT, 0.25).pipe(p, p.clone().add(at(0, 0.9, 0)), 0.75, HAZE, { sides: 20, end: 0.6, capped: true })
  for (const e of [-1, 1]) s.beam(p.clone().addScaledVector(across, e * 0.22).add(at(0, 0.9, 0)), p.clone().addScaledVector(across, e * 0.22).add(at(0, 1.9, 0)), 0.14, 0.7, HAZE, { capped: true })
  for (const e of [-1, 1]) for (const c of [0, 1]) for (const r of [0, 1]) {
    const q = p.clone().add(at(0, 1.35, 0)).addScaledVector(across, e * (0.62 + 0.52 * c)).addScaledVector(up, 0.52 * r)
    s.beam(q.clone().addScaledVector(lift, -1.7), q.clone().addScaledVector(lift, 1.9), 0.48, 0.48, PALE, { capped: true })
    s.beam(q.clone().addScaledVector(lift, 1.9), q.clone().addScaledVector(lift, 1.93), 0.4, 0.4, 0xb9b7ab, { capped: true })
  }
}

function defences(s, fine) {
  phalanx(fine.near(-156, 17, 24), shelf(s, fine, -159.4, -153, 1, 3.2), -Math.PI / 2 - 0.5)
  launcher(fine.near(-156, 17, -27), shelf(s, fine, -159.4, -153, -1, 2.6), Math.PI / 2 + 0.5)
}

function wires(s) {
  for (const x of WIRES) {
    const [ax, az] = beside(x, -WIRE_REACH), [bx, bz] = beside(x, WIRE_REACH), a = at(ax, DECK + 0.03, az), b = at(bx, DECK + 0.03, bz)
    s.use(METAL, 0.5).tube(steps(0, 1, 12).map(f => a.clone().lerp(b, f).add(at(0, 0.09 * Math.sin(Math.PI * f) ** 0.4, 0))), 0.024, 0x6a6964, { sides: 6 })
    for (const f of [0.14, 0.32, 0.5, 0.68, 0.86]) { const p = a.clone().lerp(b, f); s.use(METAL, 0.4).tube(steps(-1, 1, 6).map(u => p.clone().add(at(u * 0.55, 0.075 * (1 - u * u) - 0.01, 0))), 0.02, DARK, { sides: 5 }) }
    for (const p of [a, b]) s.use(PAINT, 0.6).pipe(p.clone().setY(DECK - 0.02), p.clone().setY(DECK + 0.12), 0.34, YELLOW, { sides: 16, end: 0.24, capped: true })
  }
}

function raisedShield(s) {
  const { x, z, wide } = SHIELDS[1], lean = 0.92, up = v => at(x + 2.3 - v * Math.cos(lean), DECK + 0.03 + v * Math.sin(lean), 0)
  for (let k = 0; k < 6; k++) {
    const c = z + (k - 2.5) * wide / 6, foot = up(0).setZ(c), top = up(4.4).setZ(c)
    s.use(PAINT, 0.7).beam(foot, top, wide / 6 - 0.06, 0.14, 0x5a5852, { capped: true })
    for (const e of [-0.45, 0.45]) s.beam(up(3.1).setZ(c + e).add(at(-0.1, 0, 0)), at(x - 1.9, DECK + 0.05, c + e), 0.12, 0.16, YELLOW, { capped: true })
    s.pipe(up(2).setZ(c).add(at(-0.1, 0, 0)), at(x - 0.7, DECK + 0.05, c), 0.07, STEEL, { sides: 10, kind: METAL })
  }
}

function landingAids(s, fine, lamps) {
  const x = -66, z = -(edge(x, -1) + 0.4), t = fine.near(x, DECK, z)
  s.use(PAINT, 0.3).block([x - 1, WALK, z - 1.6], [x + 1, DECK + 0.2, z - 0.2], HAZE)
  t.use(PAINT, 0.2).block([x - 0.3, DECK + 0.2, z - 1.2], [x + 0.3, DECK + 2.7, z - 0.5], DARK)
  for (let k = 0; k < 12; k++) t.box(x - 0.32, DECK + 0.4 + k * 0.19, z - 0.85, 0.04, 0.15, 0.5, k < 2 ? 0xff4a32 : 0xffb63d, LIT)
  for (const e of [-1, 1]) {
    t.use(PAINT, 0.2).beam(at(x, DECK + 1.5, z - 0.85 + e * 0.35), at(x, DECK + 1.5, z - 0.85 + e * 3), 0.2, 0.22, DARK, { capped: true })
    for (let k = 0; k < 5; k++) t.pipe(at(x - 0.1, DECK + 1.5, z - 0.85 + e * (0.9 + k * 0.45)), at(x - 0.15, DECK + 1.5, z - 0.85 + e * (0.9 + k * 0.45)), 0.09, 0x59ffa0, { sides: 10, capped: true, kind: LIT })
    t.use(PAINT, 0.2).beam(at(x + 0.6, WALK, z - 0.85 + e * 1.8), at(x, DECK + 1.4, z - 0.85 + e * 1.8), 0.1, 0.1, HAZE)
  }
  lamps.push({ x: x - 0.4, y: DECK + 1.5, z: z - 0.85, colour: 0xffb63d, size: 0.7 })
  const lso = -136, side = -(edge(lso, -1)), box = [lso - 3, lso + 3], w = fine.near(lso, DECK, side)
  s.use(PAINT, 0.3).block([box[0], DECK - 0.35, side - 3], [box[1], DECK - 0.15, side - 0.05], HAZE)
  s.use(FLOOR, 0.3).block([box[0] + 0.05, DECK - 0.15, side - 2.95], [box[1] - 0.05, DECK - 0.13, side - 0.05], 0x4d5557)
  for (const x of box) s.use(PAINT, 0.4).beam(at(x, GALLERY + 0.2, side + 2.3), at(x, DECK - 0.4, side - 2.7), 0.14, 0.2, HAZE)
  w.use(PAINT, 0.2).handrail([at(box[0], DECK - 0.13, side - 0.1), at(box[0], DECK - 0.13, side - 2.95), at(box[1], DECK - 0.13, side - 2.95), at(box[1], DECK - 0.13, side - 0.1)], PALE)
  w.use(CANVAS).beam(at(box[1] - 0.1, DECK + 0.9, side - 2.9), at(box[1] - 0.1, DECK + 0.9, side - 0.4), 0.04, 2, 0x2f3b33, { capped: true })
  w.use(PAINT, 0.2).box(lso + 1.9, DECK + 0.45, side - 1.2, 0.5, 1.15, 1.4, DARK)
}

function stern(s, fine, signs, lamps) {
  const front = TRANSOM + 0.02, back = -141, wide = 11.5
  s.use(FLOOR, 0.3).block([front, HANGAR - 0.2, -wide], [back, HANGAR, wide], 0x4b5355)
  s.use(PAINT, 0.4)
  for (const side of [-1, 1]) s.block([front, HANGAR, side * wide - 0.1], [back, LINTEL, side * wide + 0.1], 0xb9beba)
  s.block([back - 0.1, HANGAR, -wide], [back + 0.1, LINTEL, wide], 0xb9beba)
  s.block([front + 0.4, LINTEL - 0.2, -wide], [back, LINTEL, wide], 0xb3b8b4)
  for (let x = front + 3; x < back; x += 3) s.block([x - 0.12, LINTEL - 0.8, -wide], [x + 0.12, LINTEL - 0.2, wide], 0xa7adaa)
  const t = fine.near(-155, 11, 0)
  t.use(PAINT, 0.2).handrail([at(front + 0.25, HANGAR, -wide + 0.2), at(front + 0.25, HANGAR, wide - 0.2)], PALE)
  for (const z of [-7.5, 0, 7.5]) {
    t.use(PAINT, 0.2).box(-152, LINTEL - 0.9, z, 1.6, 0.1, 0.3, LAMP, LIT)
    lamps.push({ x: -152, y: LINTEL - 1.1, z, colour: 0xffe2b4, size: 0.5 })
  }
  for (const z of [-6.4, 5.8]) {
    t.use(PAINT, 0.3)
    for (const x of [-156, -153.4]) for (const e of [-0.6, 0.6]) t.beam(at(x, HANGAR + 0.2, z + e), at(x, HANGAR + 1.1, z + e * 0.6), 0.1, 0.1, YELLOW)
    for (const e of [-0.6, 0.6]) t.beam(at(-156.6, HANGAR + 0.25, z + e), at(-152.6, HANGAR + 0.25, z + e), 0.12, 0.14, YELLOW, { capped: true })
    loft(t, at(0, HANGAR + 1.55, z), [[-157, 0.34], [-156.4, 0.44], [-155, 0.5], [-153.4, 0.46], [-152.4, 0.52]].map(([x, r]) => steps(0, 2 * Math.PI, 20).map(a => at(x, r * Math.sin(a), r * Math.cos(a)))), 0x8b8378, { kind: METAL, about: at(-154.6, 0, 0) })
    for (let k = 0; k < 5; k++) t.use(METAL, 0.4).hoop(at(-156.2 + k * 0.85, HANGAR + 1.55, z), X, 0.52, 0.03, STEEL, { segments: 18 })
  }
  for (let z = -13.6; z <= 13.7; z += 1.6) s.use(PAINT, 0.6).beam(at(TRANSOM - 0.14, 1.6, z), at(TRANSOM - 0.14, 5.4, z), 0.34, 0.3, HAZE, { capped: true })
  for (const y of [1.5, 5.5]) s.beam(at(TRANSOM - 0.12, y, -14), at(TRANSOM - 0.12, y, 14), 0.26, 0.22, HAZE, { capped: true })
  signs.put('name', at(TRANSOM - 0.06, 7.1, 0), at(0, 0, 1), Y, 1.5)
  signs.put('draught', at(TRANSOM - 0.05, 1.9, 15.4), at(0, 0, 1), Y, 2.2)
}

function bow(s, fine, signs, lamps) {
  for (const z of [-7.4, 0, 7.4]) {
    s.use(PAINT, 0.3).hoop(at(HALF - 0.06, 17.9, z), X, 0.62, 0.17, HAZE, { segments: 24, sides: 10 })
    s.pipe(at(HALF - 0.2, 17.9, z), at(HALF - 0.02, 17.9, z), 0.56, SOOT, { sides: 24, capped: true, kind: RUBBER })
  }
  for (const side of [-1, 1]) {
    const x = 147.5, skin = y => at(x, y, side * breadth(x, y)), top = skin(11), low = skin(6.6), down = low.clone().sub(top).normalize(), out = X.clone().cross(down).multiplyScalar(side).normalize()
    if (out.z * side < 0) out.negate()
    const place = (d, a, o) => top.clone().addScaledVector(down, d).addScaledVector(X, a).addScaledVector(out, o)
    s.use(PAINT, 0.7).hoop(place(0, 0, 0.12), out, 1.0, 0.3, HAZE, { segments: 24, sides: 10 })
    s.pipe(place(0, 0, -0.3), place(0, 0, 0.16), 0.95, SOOT, { sides: 20, capped: true, kind: RUBBER })
    s.beam(place(-0.2, 0, 0.45), place(3.6, 0, 0.42), 0.5, 0.5, DARK, { capped: true })
    s.beam(place(3.5, -1.5, 0.42), place(3.5, 1.5, 0.42), 0.75, 0.85, DARK, { capped: true })
    for (const e of [-1, 1]) loft(s, HERE, [[3.7, 0.52, 0.26], [2.4, 0.5, 0.2], [1.1, 0.1, 0.05]].map(([d, w, h]) => steps(0, 2 * Math.PI, 12).map(a => place(d, e * 1.15 + w * Math.cos(a), 0.44 + h * Math.sin(a)))), DARK, { kind: PAINT, about: place(2.6, e * 1.15, 0.44) })
    const lean = (breadth(140, 8) - breadth(144, 8)) / 4, along = at(side, 0, -lean).normalize(), rise = skin(5).sub(skin(3)).normalize()
    signs.put('draught', at(143, 3.3, side * (breadth(143, 3.3) + 0.05)), along, rise, 2.4)
  }
  const mast = fine.near(HALF - 2, DECK, 0).use(PAINT, 0.2)
  for (const z of [-11.4, 11.4]) {
    mast.pipe(at(HALF - 1.6, DECK - 0.1, z), at(HALF - 1.6, DECK + 0.35, z), 0.16, YELLOW, { sides: 12, capped: true })
    lamps.push({ x: HALF - 1.6, y: DECK + 0.4, z, colour: z > 0 ? 0x4dff92 : 0xff4030, size: 0.6 })
  }
}

function whips(fine) {
  for (const [x, side, tall] of [[96, 1, 10.7], [88.6, 1, 10.7], [-90, 1, 9], [104, -1, 10.7], [40, -1, 9], [-12, -1, 10.7], [-48, -1, 9]]) {
    const foot = at(x, WALK, side * (edge(x, side) + OUT + 0.3)), s = fine.near(x, DECK, foot.z).use(PAINT, 0.2), tip = foot.clone().add(at(0.4, tall * 0.62, side * tall * 0.76))
    s.box(foot.x, foot.y - 0.1, foot.z - side * 0.1, 0.6, 0.2, 0.6, HAZE)
    s.pipe(foot, foot.clone().lerp(tip, 0.13), 0.17, DARK, { sides: 12, end: 0.12, capped: true })
    s.pipe(foot.clone().lerp(tip, 0.13), tip, 0.06, PALE, { sides: 7, end: 0.02 })
  }
}

function wheeled(s, spots, radius, wide) {
  for (const p of spots) {
    s.use(RUBBER, 0.4).pipe(p.clone().add(at(0, radius, -wide / 2)), p.clone().add(at(0, radius, wide / 2)), radius, 0x191a1a, { sides: 18, capped: true })
    s.use(PAINT, 0.3).pipe(p.clone().add(at(0, radius, -wide / 2 - 0.012)), p.clone().add(at(0, radius, wide / 2 + 0.012)), radius * 0.55, WHITE, { sides: 14, capped: true })
  }
}
const corners = (x, z, long, wide) => [-1, 1].flatMap(a => [-1, 1].map(b => at(x + a * long, DECK, z + b * wide)))

function tractor(s, x, z, hex) {
  wheeled(s, corners(x, z, 1.05, 0.72), 0.34, 0.26)
  s.use(PAINT, 0.4).block([x - 1.75, DECK + 0.3, z - 0.6], [x + 1.75, DECK + 0.72, z + 0.6], hex)
  s.block([x - 0.1, DECK + 0.72, z - 0.85], [x + 1.75, DECK + 1.02, z + 0.85], hex)
  s.block([x - 1.75, DECK + 0.72, z - 0.85], [x - 0.75, DECK + 0.98, z + 0.85], hex)
  s.use(CANVAS).box(x - 0.42, DECK + 0.8, z - 0.35, 0.5, 0.14, 0.5, SOOT)
  s.box(x - 0.68, DECK + 1.05, z - 0.35, 0.1, 0.42, 0.5, SOOT)
  s.use(PAINT, 0.3).pipe(at(x + 0.05, DECK + 0.95, z - 0.35), at(x - 0.12, DECK + 1.2, z - 0.35), 0.025, SOOT, { sides: 6 })
  s.hoop(at(x - 0.12, DECK + 1.2, z - 0.35), at(-0.55, 0.83, 0), 0.19, 0.018, SOOT, { segments: 14 })
  s.use(GRATING).box(x + 0.9, DECK + 1.03, z, 1.1, 0.02, 1.2, SOOT)
  s.use(METAL, 0.3).box(x - 1.88, DECK + 0.5, z, 0.26, 0.12, 0.2, STEEL)
}

function crashCrane(s, x, z) {
  wheeled(s, corners(x, z, 2.7, 1.25), 0.72, 0.6)
  s.use(PAINT, 0.4).block([x - 4, DECK + 0.75, z - 1.15], [x + 4, DECK + 1.5, z + 1.15], YELLOW)
  s.block([x - 3.9, DECK + 1.5, z - 1.5], [x - 0.6, DECK + 2.7, z + 1.5], YELLOW)
  for (const e of [-1, 1]) for (let k = 0; k < 6; k++) s.box(x - 3.4 + k * 0.42, DECK + 2.1, z + e * 1.51, 0.26, 0.7, 0.03, SOOT)
  s.block([x - 0.2, DECK + 1.5, z - 1.5], [x + 1.3, DECK + 2.95, z - 0.35], YELLOW)
  s.block([x + 0.1, DECK + 2.1, z - 1.52], [x + 1.32, DECK + 2.8, z - 0.33], SOOT)
  for (const e of [-0.7, 0.7]) s.beam(at(x - 1.6, DECK + 2.7, z + e), at(x - 2.5, DECK + 5.4, z + e * 0.6), 0.22, 0.3, YELLOW, { capped: true })
  s.lattice(at(x + 1.2, DECK + 2.4, z + 0.45), at(x + 8.4, DECK + 5.1, z + 0.45), 0.95, 0.5, 8, YELLOW, { chord: 0.12, brace: 0.06 })
  const head = at(x + 8.4, DECK + 5.1, z + 0.45)
  for (const e of [-0.4, 0.4]) s.use(METAL, 0.4).pipe(at(x - 2.5, DECK + 5.4, z + e), head.clone().add(at(0, 0.2, e * 0.4)), 0.02, SOOT, { sides: 5 })
  s.pipe(head, head.clone().add(at(0, -2.2, 0)), 0.02, SOOT, { sides: 5 })
  s.use(PAINT, 0.4).ball(head.clone().add(at(0, -2.4, 0)), 0.24, YELLOW, { rows: 8, sides: 12 })
  s.hoop(head.clone().add(at(0, -2.85, 0)), at(0, 0, 1), 0.17, 0.045, STEEL, { segments: 12, sweep: 4.6, from: 1.8 })
}

function bombCart(s, x, z) {
  wheeled(s, corners(x, z, 1, 0.55), 0.22, 0.14)
  s.use(PAINT, 0.4)
  for (const e of [-0.4, 0.4]) s.box(x, DECK + 0.46, z + e, 2.6, 0.12, 0.1, YELLOW)
  for (const e of [-0.9, 0.9]) s.box(x + e, DECK + 0.46, z, 0.12, 0.12, 1, YELLOW)
  for (const e of [-0.32, 0.32]) {
    loft(s, at(x, DECK + 0.72, z + e), [[1.5, 0.02], [1.2, 0.13], [0.6, 0.2], [-0.6, 0.2], [-1.15, 0.1]].map(([u, r]) => steps(0, 2 * Math.PI, 14).map(a => at(u, r * Math.sin(a), r * Math.cos(a)))), 0x6d7170, { kind: PAINT })
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; s.beam(at(x - 1.3, DECK + 0.72 + 0.14 * Math.sin(a), z + e + 0.14 * Math.cos(a)), at(x - 0.9, DECK + 0.72 + 0.14 * Math.sin(a), z + e + 0.14 * Math.cos(a)), 0.02, 0.2, 0x6d7170) }
    s.hoop(at(x + 0.95, DECK + 0.72, z + e), X, 0.165, 0.014, YELLOW, { segments: 14 })
  }
}

function vehicles(fine) {
  for (const [x, z, hex] of [[71, 11.4, WHITE], [24, 20, WHITE], [20.4, 24, YELLOW], [-36.6, 14.5, WHITE], [-70.6, 15.6, WHITE], [-97.4, 21, YELLOW], [-88, -30, WHITE], [16, 9, WHITE]]) tractor(fine.near(x, DECK, z), x, z, hex)
  crashCrane(fine.near(-60, DECK, 21), -61, 21.4)
  for (const [x, z] of [[-43.6, 20.6], [-39.6, 22.8], [-39.6, 25], [-39.6, 27.2], [70, 5.6]]) bombCart(fine.near(x, DECK, z), x, z)
}

export function fitGear(s, fine, signs, lamps) {
  walkways(fine, lamps)
  rafts(fine)
  defences(s, fine)
  wires(fine.near(-93, DECK, 0))
  raisedShield(s)
  landingAids(s, fine, lamps)
  stern(s, fine, signs, lamps)
  bow(s, fine, signs, lamps)
  whips(fine)
  vehicles(fine)
  for (const { from, to, side } of LIFTS) for (const x of [from + 6, to - 6]) {
    fine.near(x, LINTEL, side * 18).use(PAINT, 0.2).box(x, LINTEL - 0.3, side * 18.6, 1.4, 0.1, 0.25, LAMP, LIT)
    lamps.push({ x, y: LINTEL - 0.7, z: side * 18.4, colour: 0xffe2b4, size: 0.6 })
  }
}

const TROUSERS = 0x27303a, BOOT = 0x15130f, SKIN = 0x9a6d50, JERSEYS = { yellow: 0xc99a16, green: 0x2c6a3a, red: 0x9c2219, purple: 0x58307a, blue: 0x234f92, brown: 0x5f4026, white: 0xc8c8c2 }
export function person(s, x, z, facing, jersey, stance = 'stand', y = DECK) {
  const c = Math.cos(facing), n = Math.sin(facing), hex = JERSEYS[jersey], spot = (a, h, b) => at(x + a * c + b * n, y + h, z - a * n + b * c), low = stance === 'kneel' ? 0.42 : 0
  const limb = (...rows) => rows.slice(1).forEach(([p, r], k) => { const [q, w] = rows[k]; s.pipe(q, p, w, limb.hex, { sides: 9, end: r }); s.ball(p, r, limb.hex, { rows: 5, sides: 9 }) })
  s.use(CANVAS)
  limb.hex = TROUSERS
  for (const e of [-1, 1]) {
    if (stance === 'kneel') limb([spot(0, 0.95 - low, e * 0.1), 0.095], [spot(e > 0 ? 0.42 : 0.12, e > 0 ? 0.5 : 0.1, e * 0.13), 0.07], [spot(e > 0 ? 0.36 : -0.34, 0.1, e * 0.13), 0.05])
    else limb([spot(0, 0.93, e * 0.1), 0.1], [spot(0.03, 0.5, e * 0.14), 0.075], [spot(-0.02, 0.12, e * 0.16), 0.055])
    const foot = stance === 'kneel' ? spot(e > 0 ? 0.36 : -0.34, 0.06, e * 0.13) : spot(-0.02, 0.06, e * 0.16)
    s.use(RUBBER, 0.3).beam(foot.clone().sub(at(0.09 * c, 0, -0.09 * n)), foot.clone().add(at(0.2 * c, 0, -0.2 * n)), 0.1, 0.12, BOOT, { capped: true })
    s.use(CANVAS)
  }
  const torso = [[0.88, 0.13, 0.17], [1.0, 0.13, 0.17], [1.2, 0.15, 0.2], [1.38, 0.14, 0.21], [1.47, 0.09, 0.14], [1.52, 0.05, 0.06]].map(([h, a, b]) => steps(0, 2 * Math.PI, 14).map(t => spot(a * Math.cos(t), h - low, b * Math.sin(t))))
  loft(s, HERE, torso, hex, { kind: CANVAS, about: spot(0, 1.2 - low, 0) })
  loft(s, HERE, [[1.02, 0.17, 0.205], [1.2, 0.19, 0.225], [1.4, 0.175, 0.215]].map(([h, a, b]) => steps(0, 2 * Math.PI, 14).map(t => spot(a * Math.cos(t), h - low, b * Math.sin(t)))), hex, { kind: CANVAS, about: spot(0, 1.2 - low, 0) })
  limb.hex = hex
  const arms = { stand: [[0.05, 1.14, 0.3], [0.16, 0.92, 0.28]], signal: [[0.06, 1.55, 0.38], [0.12, 1.84, 0.34]], point: [[0.3, 1.36, 0.28], [0.58, 1.4, 0.26]], kneel: [[0.2, 1.14, 0.27], [0.42, 1.2, 0.2]] }[stance]
  for (const e of [-1, 1]) {
    const [elbow, hand] = stance === 'point' && e < 0 ? [[0.05, 1.14, 0.3], [0.16, 0.92, 0.28]] : arms, p = ([a, h, b]) => spot(a, h - low, e * b)
    limb([spot(0, 1.41 - low, e * 0.2), 0.07], [p(elbow), 0.052], [p(hand), 0.042])
    s.ball(p(hand).add(at(0.03 * c, 0.01, -0.03 * n)), 0.05, SOOT, { rows: 5, sides: 8 })
  }
  s.pipe(spot(0, 1.5 - low, 0), spot(0.01, 1.6 - low, 0), 0.05, SKIN, { sides: 8 })
  s.ball(spot(0.02, 1.67 - low, 0), 0.105, SKIN, { rows: 8, sides: 12, squash: 1.15 })
  s.use(PAINT, 0.2).ball(spot(-0.012, 1.71 - low, 0), 0.125, hex, { rows: 8, sides: 14 })
  for (const e of [-1, 1]) s.pipe(spot(0, 1.67 - low, e * 0.09), spot(0, 1.67 - low, e * 0.155), 0.05, SOOT, { sides: 10, capped: true })
  s.beam(spot(0.105, 1.7 - low, -0.075), spot(0.105, 1.7 - low, 0.075), 0.05, 0.065, SOOT, { capped: true })
}

export const CREW = [
  [58.5, -0.6, 2.6, 'yellow', 'signal'], [66, 3.4, 2.7, 'yellow', 'point'], [51.4, -8.4, 1.2, 'green', 'kneel'], [57.4, -5.6, 3.1, 'green', 'kneel'], [50, 1.6, -1.8, 'red', 'stand'], [45.6, 3.6, -0.6, 'red', 'stand'], [62.5, 2.4, 2.4, 'white', 'stand'], [68, 2.2, 3.1, 'yellow', 'stand'], [48.6, -9.8, 1.0, 'brown', 'stand'],
  [70.4, 8.2, 1.2, 'purple', 'stand'], [71.6, 7.4, 3.2, 'purple', 'stand'], [22, 17.2, 0.4, 'blue', 'stand'], [23.6, 17.6, 2.8, 'blue', 'stand'], [18.4, 21.4, 1.8, 'yellow', 'point'], [-37, 19.4, 1.2, 'red', 'stand'], [-38.2, 20.4, -0.2, 'red', 'kneel'], [-34.6, 17.6, 2.4, 'brown', 'stand'],
  [-66, 11.8, 1.5, 'green', 'stand'], [-67.4, 12.6, 0.6, 'green', 'stand'], [-68.6, 17.4, 2.2, 'blue', 'stand'], [-96, 18.4, 0.6, 'yellow', 'signal'], [-100, 16.6, 0.9, 'blue', 'stand'], [-86, -26.4, 1.4, 'blue', 'stand'], [-84.4, -27.4, 2.8, 'brown', 'stand'],
  [-135, -26.9, 3.0, 'white', 'point', DECK - 0.13], [-136.4, -26.4, 3.1, 'white', 'stand', DECK - 0.13], [-137.4, -27.2, 3.0, 'white', 'stand', DECK - 0.13], [118, 1.4, 0.5, 'green', 'stand'], [119.2, 0.6, 3.4, 'green', 'stand'], [-22, 3.8, 1.9, 'white', 'stand'],
]
