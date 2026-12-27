import * as THREE from 'three'
import { HAZARD, METAL, PAINT, RUBBER, Steel } from './steel.js'

const { smoothstep } = THREE.MathUtils
const at = (x, y, z) => new THREE.Vector3(x, y, z), Z = at(0, 0, 1)
const YELLOW = 0xd9a21b, FORGED = 0x34383a, WIRE = 0x3a3835, BRIGHT = 0x8b9094, GREASE = 0x231f1b
const SHEAVE = 0.5, PIN = -1.05, BOWL = -2.46, FALLS = [-0.13, 0.13]

function outline(top, foot, steps = 14) {
  const lean = Math.asin((top - foot) / -PIN), arc = (r, y, from, to) => Array.from({ length: steps + 1 }, (_, k) => {
    const a = from + (to - from) * k / steps
    return [Math.max(r * Math.sin(a), 0.001), y + r * Math.cos(a)]
  })
  return [...arc(top, 0, 0, Math.PI / 2 + lean), ...arc(foot, PIN, Math.PI / 2 + lean, Math.PI)]
}

function plate(s, edge, z0, z1, hex, kind) {
  const point = ([x, y], side, z) => at(side * x, y, z)
  for (let k = 0; k < edge.length - 1; k++) {
    const [p, q] = [edge[k], edge[k + 1]]
    s.face(point(q, -1, z1), point(q, 1, z1), point(p, 1, z1), point(p, -1, z1), hex, kind)
    s.face(point(q, 1, z0), point(q, -1, z0), point(p, -1, z0), point(p, 1, z0), hex, kind)
    s.face(point(q, 1, z1), point(q, 1, z0), point(p, 1, z0), point(p, 1, z1), hex)
    s.face(point(q, -1, z0), point(q, -1, z1), point(p, -1, z1), point(p, -1, z0), hex)
  }
}

function forging(s, stations, hex, sides = 20) {
  let along = 0
  const rings = stations.map(({ centre, deep, wide }, k) => {
    const ahead = (stations[k + 1] ?? stations[k]).centre.clone().sub((stations[k - 1] ?? stations[k]).centre).normalize(), out = ahead.clone().cross(Z)
    if (k) along += centre.distanceTo(stations[k - 1].centre)
    return { centre, along, radius: Math.max(deep, wide), spots: Array.from({ length: sides + 1 }, (_, i) => {
      const a = 2 * Math.PI * i / sides, c = Math.cos(a), v = Math.sin(a), broad = wide * (1 - 0.22 * c)
      return { p: centre.clone().addScaledVector(out, deep * c).addScaledVector(Z, broad * v), n: out.clone().multiplyScalar(c / deep).addScaledVector(Z, v / broad).normalize() }
    }) }
  })
  s.rings(rings, hex)
  const end = rings.at(-1)
  s.disc(end, stations.at(-1).centre.clone().sub(stations.at(-2).centre).normalize(), hex, false)
}

function lift(s) {
  const bowl = (degrees, r) => at(r * Math.cos(degrees * Math.PI / 180), BOWL + r * Math.sin(degrees * Math.PI / 180), 0)
  const neck = new THREE.CatmullRomCurve3([at(0, PIN - 0.3, 0), at(0, BOWL + 0.86, 0), at(-0.03, BOWL + 0.70, 0), at(-0.13, BOWL + 0.55, 0), at(-0.27, BOWL + 0.36, 0), bowl(160, 0.42)])
  const stations = Array.from({ length: 19 }, (_, k) => {
    const f = k / 18, swell = smoothstep(f, 0.35, 1)
    return { centre: neck.getPoint(f), deep: 0.082 + 0.05 * swell, wide: 0.082 + 0.018 * swell }
  })
  for (let k = 1; k <= 30; k++) {
    const f = k / 30, taper = smoothstep(f, 0.5, 1)
    stations.push({ centre: bowl(160 + 232 * f, 0.42 + 0.075 * smoothstep(f, 0.78, 1)), deep: 0.132 + 0.012 * Math.sin(Math.PI * Math.min(f * 2, 1)) - 0.092 * taper, wide: 0.10 - 0.055 * taper })
  }
  s.use(PAINT, 0.55)
  forging(s, stations, FORGED)
  const hinge = at(0.05, BOWL + 0.60, 0), tip = bowl(388, 0.45)
  s.use(METAL)
  s.pipe(hinge.clone().setZ(-0.11), hinge.clone().setZ(0.11), 0.026, BRIGHT, { sides: 12, capped: true })
  for (const z of [-0.05, 0.05]) s.beam(hinge.clone().setZ(z), tip.clone().setZ(z * 0.6), 0.014, 0.055, BRIGHT, { capped: true })
  s.beam(hinge.clone().lerp(tip, 0.25), tip, 0.075, 0.014, BRIGHT, { capped: true })
  for (const z of [-0.085, 0.085]) s.hoop(hinge.clone().setZ(z), Z, 0.036, 0.007, GREASE, { segments: 14, sides: 5 })
}

export function hookBlock(drop) {
  const s = new Steel(9), cheek = outline(0.66, 0.30), weight = outline(0.50, 0.21)
  s.use(METAL)
  for (const z of FALLS) {
    for (const side of [-1, 1]) s.pipe(at(side * SHEAVE, 0, z), at(side * SHEAVE, drop, z), 0.026, WIRE, { sides: 8 })
    s.hoop(at(0, 0, z), Z, SHEAVE, 0.026, WIRE, { segments: 40, sides: 6 })
    s.pipe(at(0, 0, z - 0.03), at(0, 0, z + 0.03), SHEAVE - 0.015, GREASE, { sides: 40, capped: true })
    for (const side of [-1, 1]) s.pipe(at(0, 0, z + side * 0.03), at(0, 0, z + side * 0.062), SHEAVE + 0.01, BRIGHT, { sides: 40, end: SHEAVE + 0.055, capped: true })
  }
  s.use(PAINT, 0.6)
  plate(s, cheek, -0.02, 0.02, YELLOW)
  for (const side of [-1, 1]) {
    const from = z => side * z, span = (a, b) => [Math.min(from(a), from(b)), Math.max(from(a), from(b))]
    plate(s, cheek, ...span(0.23, 0.265), YELLOW)
    plate(s, weight, ...span(0.265, 0.36), YELLOW, HAZARD)
    s.use(METAL)
    s.pipe(at(0, 0, from(0.36)), at(0, 0, from(0.385)), 0.17, BRIGHT, { sides: 28, capped: true })
    s.pipe(at(0, 0, from(0.385)), at(0, 0, from(0.45)), 0.095, FORGED, { sides: 6, capped: true })
    s.bolts(at(0, 0, from(0.385)), at(0, 0, side), 0.135, 0.016, 8, BRIGHT)
    s.pipe(at(0, PIN, from(0.36)), at(0, PIN, from(0.40)), 0.12, FORGED, { sides: 24, capped: true })
    s.use(PAINT, 0.6)
    for (const x of [-0.46, 0.46]) s.pipe(at(x, -0.5, from(0.02)), at(x, -0.5, from(0.29)), 0.035, FORGED, { sides: 10, capped: true })
  }
  s.use(METAL)
  s.pipe(at(0, PIN, -0.36), at(0, PIN, 0.36), 0.13, FORGED, { sides: 24 })
  s.pipe(at(0, PIN - 0.12, 0), at(0, PIN - 0.30, 0), 0.20, FORGED, { sides: 32, capped: true })
  s.pipe(at(0, PIN - 0.30, 0), at(0, PIN - 0.33, 0), 0.215, BRIGHT, { sides: 32, capped: true })
  s.pipe(at(0, PIN - 0.33, 0), at(0, PIN - 0.44, 0), 0.15, FORGED, { sides: 6, capped: true })
  s.use(RUBBER)
  s.hoop(at(0, PIN - 0.305, 0), at(0, 1, 0), 0.21, 0.012, GREASE, { segments: 32 })
  lift(s)
  return s.geometry().translate(0, -drop, 0)
}
