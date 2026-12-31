import * as THREE from 'three'
import { BAG } from './trawler-plan.js'
import { growFish } from './trawler-fish.js'
import { Tubes } from './tubes.js'

const { PI, cos, sin, abs } = Math, { clamp, lerp, smoothstep } = THREE.MathUtils
const HANGS = 0.55, LONG = 3.25, INTO_THE_COIL = { y: -0.56, r: 0.066 }, STEPS = 9, CAUGHT = 1650, LAYERS = 3, CLOSE = 13
const TWINE = { thick: 0.0065, lifted: 0.018, from: 0.095, turns: 2.6, strands: 30 }
const ROPE = { rings: [0.40, 0.62, 0.84], uprights: 6, first: 0.3, ring: 0.0165, upright: 0.0135, coil: 0.0185, lashing: 0.0038 }

const lump = (a, t) => 1 + 0.05 * sin(3 * a + 5 * t) + 0.03 * sin(5 * a - 9 * t)
const girth = t => t <= 0.10 ? 0.09 : t >= 1 ? 0 : 0.09 + 0.80 * sin(PI * clamp((t - 0.10) / 0.90, 0, 1) ** 1.55) ** 0.62
/** a place on the full net: round it, down it from its neck, and outward */
const spot = (a, t, lift = 0, out = new THREE.Vector3()) => { const r = girth(t) * lump(a, t) + lift; return out.set(BAG.x + r * cos(a), BAG.y - HANGS - (LONG - HANGS) * t, BAG.z - r * sin(a)) }

function chance(seed) {
  let s = seed
  return () => {
    s = s + 0x6D2B79F5 | 0
    let t = Math.imul(s ^ s >>> 15, 1 | s)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

/** where the baked daylight for the outside of the net is kept */
function daylightOutside({ geometry: { attributes: { position, normal, uv1 } }, matrixWorld }) {
  const at = new THREE.Vector3(), faces = new THREE.Vector3()
  let best = 0, least = Infinity
  for (let i = 0; i < position.count; i++) {
    const high = at.fromBufferAttribute(position, i).applyMatrix4(matrixWorld).y - BAG.y, off = abs(high + 0.95) - faces.fromBufferAttribute(normal, i).transformDirection(matrixWorld).dot(at.setY(BAG.y).sub(BAG).normalize())
    if (off < least) [least, best] = [off, i]
  }
  return [uv1.getX(best), uv1.getY(best)]
}

/** Rope laid up of three strands along paths; `uv` holds which strand a place is on, and how far along the lay. */
function layRope(runs, light) {
  const position = [], normal = [], uv = [], uv1 = [], index = [], ahead = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3(), out = new THREE.Vector3(), step = new THREE.Vector3()
  for (const { path, r, closed = false, sides = 11 } of runs) {
    const curve = new THREE.CatmullRomCurve3(path, closed), long = curve.getLength(), many = Math.max(Math.ceil(long / (0.62 * r)), 6), points = (curve.arcLengthDivisions = 40 * path.length, curve.updateArcLengths(), curve.getSpacedPoints(many)), pitch = closed ? long / Math.round(long / (2.5 * r)) : 2.5 * r, first = position.length / 3
    side.set(0, 1, 0)
    points.forEach((p, i) => {
      step.subVectors(points[Math.min(i + 1, many)], points[Math.max(i - 1, 0)])
      ahead.copy(closed && (i === 0 || i === many) ? step.subVectors(points[1], points[many - 1]) : step).normalize()
      side.addScaledVector(ahead, -side.dot(ahead))
      if (side.lengthSq() < 0.02) side.set(ahead.y, -ahead.x, 0.01)
      side.normalize()
      over.crossVectors(ahead, side)
      const s = i / many * long, tapered = closed ? 1 : Math.min(1, 0.55 + Math.min(i, many - i) * 0.2)
      for (let k = 0; k <= sides; k++) {
        const a = 2 * PI * k / sides, phase = 3 * a - 2 * PI * s / pitch, lobe = Math.abs(cos(phase / 2)), fat = r * tapered * (0.84 + 0.20 * lobe)
        out.copy(side).multiplyScalar(cos(a)).addScaledVector(over, sin(a))
        position.push(p.x + out.x * fat, p.y + out.y * fat, p.z + out.z * fat)
        normal.push(out.x, out.y, out.z)
        uv.push(phase / (2 * PI), s / r)
        uv1.push(...light)
        if (i && k) { const o = position.length / 3 - 1, q = o - sides - 1; index.push(q - 1, q, o, q - 1, o, o - 1) }
      }
    })
    if (!closed) for (const [ring, way] of [[first, -1], [first + many * (sides + 1), 1]]) for (let k = 1; k < sides - 1; k++) index.push(ring, ...way > 0 ? [ring + k, ring + k + 1] : [ring + k + 1, ring + k])
  }
  const made = new THREE.BufferGeometry()
  for (const [name, list, wide] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['uv1', uv1, 2]]) made.setAttribute(name, new THREE.Float32BufferAttribute(list, wide))
  return made.setIndex(index)
}

/** hoops about the net over ropes running down it, lashed where they cross, all hung from a coil and tied off beneath */
function ropework(light) {
  const runs = [], uprights = Array.from({ length: ROPE.uprights }, (_, k) => 2 * PI * k / ROPE.uprights + ROPE.first), wanders = (a, t) => a + 0.035 * sin(5.1 * t + 2.7 * a) * smoothstep(t, 0.15, 0.4) * (1 - smoothstep(t, 0.8, 0.97))
  const about = (da, wide) => Math.exp(-((Math.atan2(sin(da), cos(da)) / wide) ** 2))
  for (const a of uprights) {
    const path = [0, 0.35, 0.7].map(s => { const r = lerp(INTO_THE_COIL.r + 0.012, 0.09 * lump(a, 0.085) + 0.030, s * s * (3 - 2 * s)); return new THREE.Vector3(BAG.x + r * cos(a), BAG.y + lerp(INTO_THE_COIL.y, -HANGS - (LONG - HANGS) * 0.085, s), BAG.z - r * sin(a)) })
    for (let i = 0; i <= 30; i++) { const t = lerp(0.085, 0.992, i / 30); path.push(spot(wanders(a, t), t, 0.028)) }
    runs.push({ path, r: ROPE.upright })
  }
  for (const t of ROPE.rings) {
    const crossings = uprights.map(a => wanders(a, t)), dips = a => t + 0.0045 * sin(2 * a + 9 * t) + 0.003 * sin(5 * a)
    runs.push({ closed: true, r: ROPE.ring, path: Array.from({ length: 72 }, (_, k) => { const a = 2 * PI * k / 72; return spot(a, dips(a), 0.027 + 0.026 * crossings.reduce((most, c) => Math.max(most, about(a - c, 0.045 / girth(t))), 0)) }) })
    for (const [n, a] of crossings.entries()) {
      const middle = spot(a, dips(a), 0.040), out = new THREE.Vector3(cos(a), 0, -sin(a)), along = new THREE.Vector3(-sin(a), 0, -cos(a)), down = new THREE.Vector3(0, -1, 0)
      for (const way of [-1, 1]) for (let q = -1; q <= 1; q++) {
        const across = along.clone().multiplyScalar(way * 0.72).addScaledVector(down, 0.70), aside = along.clone().multiplyScalar(0.70).addScaledVector(down, -way * 0.72)
        runs.push({ closed: true, r: ROPE.lashing, sides: 7, path: Array.from({ length: 12 }, (_, k) => { const b = 2 * PI * k / 12; return middle.clone().addScaledVector(across, 0.030 * cos(b)).addScaledVector(out, 0.034 * sin(b)).addScaledVector(aside, 0.0085 * q + 0.002 * sin(n + 3 * q)) }) })
      }
    }
  }
  const at = (x, y, z) => new THREE.Vector3(BAG.x + x, BAG.y + y, BAG.z + z), TURNS = 5
  runs.push({ r: ROPE.coil, path: Array.from({ length: TURNS * 20 + 1 }, (_, k) => { const a = 2 * PI * k / 20 + 0.6, up = k / 20, r = 0.106 + 0.004 * sin(1.7 * k) - 0.05 * Math.max(up - TURNS + 0.25, 0) - 0.05 * Math.max(0.25 - up, 0); return at(r * cos(a), -0.635 + 0.0345 * up, -r * sin(a)) }) })
  for (const x of [-0.032, 0.002, 0.034]) runs.push({ r: 0.0145, path: [at(1.4 * x, -0.60, 0.060), at(1.2 * x, -0.535, 0.052), at(x, -0.484, 0.032), at(x, -0.458, 0), at(x, -0.484, -0.032), at(1.2 * x, -0.535, -0.052), at(1.4 * x, -0.60, -0.060)] })
  runs.push({ r: ROPE.coil, path: [[0, 0.08, 0], [0, -0.05, 0], [0.10, -0.14, -0.04], [0.03, -0.10, 0.09], [-0.07, -0.07, 0.03], [-0.045, -0.13, -0.05], [0.03, -0.12, -0.02], [-0.02, -0.24, -0.03], [-0.05, -0.45, -0.05], [-0.035, -0.62, -0.02]].map(([x, y, z]) => at(x, -LONG + 0.02 + y, z)) })
  return layRope(runs, light)
}

/** the twine of the net gathered at its neck and carried up into the coil it hangs by */
function gatherNeck(material, light) {
  const { thick, lifted, from, turns, strands } = TWINE, tubes = new Tubes(Array(2 * strands).fill(STEPS), material, 0, 5), foot = -HANGS - (LONG - HANGS) * from
  for (let n = 0; n < 2 * strands; n++) {
    const way = n < strands ? 1 : -1, a = 2 * PI * n / strands + way * turns * from, wide = 0.09 * lump(a, from) + lifted
    tubes.lay(n, (s, p) => {
      const r = lerp(wide, INTO_THE_COIL.r, s * s * (3 - 2 * s)), turned = a - way * 0.35 * s
      p.set(BAG.x + r * cos(turned), BAG.y + lerp(foot, INTO_THE_COIL.y, s), BAG.z - r * sin(turned))
    }, () => thick)
  }
  const { geometry, mesh } = tubes
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => light).flat(), 2))
  return mesh
}

/** the catch, crammed flank outward against the inside of the net; from afar it is drawn from a plainer fish */
function shoal(material, light) {
  const random = chance(11), places = new THREE.InstancedBufferAttribute(new Float32Array(16 * CAUGHT), 16), own = new Float32Array(4 * CAUGHT), lit = new Float32Array(2 * CAUGHT), DOWN = 400, area = [0]
  for (let k = 1; k <= DOWN; k++) area.push(area[k - 1] + girth(lerp(0.17, 0.985, k / DOWN)) + 0.10)
  const x = new THREE.Vector3(), y = new THREE.Vector3(), out = new THREE.Vector3(), round = new THREE.Vector3(), down = new THREE.Vector3(), at = new THREE.Vector3(), tip = new THREE.Vector3(), place = new THREE.Matrix4(), e = 0.01
  for (let i = 0, k = 1; i < CAUGHT; i++) {
    const share = (i + 0.9 * random()) / CAUGHT * area[DOWN]
    while (area[k] < share) k++
    const t = lerp(0.17, 0.985, k / DOWN), a = 2.399963 * Math.floor(i / LAYERS) + 0.9 * (i % LAYERS) + 0.3 * (random() - 0.5), layer = i % LAYERS, deep = 0.030 + 0.040 * layer + 0.010 * random()
    round.subVectors(spot(a + e, t), spot(a - e, t)).normalize()
    down.subVectors(spot(a, t + e), spot(a, t - e)).normalize()
    out.crossVectors(down, round).normalize()
    if (out.x * cos(a) - out.z * sin(a) < 0) out.negate()
    const lies = (1.1 * sin(2 * a + 4 * t + 2.1 * layer) + 0.7 * sin(9 * t - a) + 0.7 * (random() - 0.5)) * clamp(girth(t) / 0.62, 0.25, 1) + (random() < 0.45 ? PI : 0), side = random() < 0.5 ? 1 : -1, long = 0.29 + 0.13 * random() ** 1.4
    x.copy(down).multiplyScalar(cos(lies)).addScaledVector(round, sin(lies))
    out.addScaledVector(round, 0.24 * (random() - 0.5)).addScaledVector(x, 0.09 * (random() - 0.5)).normalize()
    x.addScaledVector(out, -x.dot(out)).normalize()
    y.crossVectors(out, x)
    spot(a, t, -deep, at)
    const over = [-0.5, 0.5].map(end => { tip.copy(at).addScaledVector(x, end * long * side); const low = clamp((BAG.y - HANGS - tip.y) / (LONG - HANGS), 0, 1); return Math.hypot(tip.x - BAG.x, tip.z - BAG.z) - girth(low) * lump(Math.atan2(BAG.z - tip.z, tip.x - BAG.x), low) + 0.045 })
    at.addScaledVector(out, -Math.max(...over, 0))
    place.makeBasis(x.multiplyScalar(long * side), y.multiplyScalar(long * 1.12), out.multiplyScalar(long * 1.1 * side)).setPosition(at).toArray(places.array, 16 * i)
    const lot = random()
    own.set([lot < 0.42 ? 0 : lot < 0.80 ? 1 : 2, side, 0.9 * (random() - 0.5), layer + 0.99 * random()], 4 * i)
    lit.set(light, 2 * i)
  }
  return [growFish(12), growFish(6, 2, 2)].map(geometry => {
    geometry.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4)).setAttribute('uv1', new THREE.InstancedBufferAttribute(lit, 2))
    const mesh = new THREE.InstancedMesh(geometry, material, CAUGHT)
    mesh.instanceMatrix = places
    return Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
  })
}

const IN_A_BOX = 38
/** fish lying on the ice of one box, in place of the plain ones in `old` */
export function boxed({ geometry: { index, attributes: { uv1 } } }, material, seed) {
  const random = chance(seed), geometry = growFish(16), mesh = new THREE.InstancedMesh(geometry, material, IN_A_BOX), own = [], lit = [], place = new THREE.Matrix4(), turn = new THREE.Euler(), quaternion = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), light = [uv1.getX(index.getX(0)), uv1.getY(index.getX(0))]
  for (let i = 0; i < IN_A_BOX; i++) {
    const long = 0.27 + 0.07 * random(), side = random() < 0.5 ? 1 : -1, lot = random()
    turn.set(-side * PI / 2 + 0.3 * (random() - 0.5), 0.5 * (random() - 0.5) + (random() < 0.5 ? PI : 0), 0, 'YXZ')
    mesh.setMatrixAt(i, place.compose(at.set(0.34 * (random() - 0.5), -0.070 + 0.135 * i / IN_A_BOX, 0.27 * ((i * 0.618) % 1 - 0.5)), quaternion.setFromEuler(turn), size.setScalar(long)))
    own.push(lot < 0.42 ? 0 : lot < 0.80 ? 1 : 2, side, 0.5 * (random() - 0.5), random())
    lit.push(...light)
  }
  geometry.setAttribute('own', new THREE.InstancedBufferAttribute(new Float32Array(own), 4)).setAttribute('uv1', new THREE.InstancedBufferAttribute(new Float32Array(lit), 2))
  return Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
}

/** dresses the bare net of the model with its ropes and its catch; `old` holds the parts these stand in for */
export function fillNet(old, skin) {
  const light = daylightOutside(old.bagrope), ropes = new THREE.Mesh(ropework(light), skin('laidrope')), [close, plain] = shoal(skin('fish'), light), from = new THREE.Vector3()
  const inside = new THREE.Group()
  inside.scale.set(0.76, 0.97, 0.76)
  inside.position.y = -0.06
  Object.assign(ropes, { castShadow: true, receiveShadow: true, frustumCulled: false })
  return {
    parts: [ropes, close, plain, gatherNeck(old.bagnet.material, light)],
    fill(bag) {
      bag.add(inside)
      inside.add(old.bagcore)
    },
    look(camera, bag) {
      close.visible = bag.getWorldPosition(from).distanceTo(camera.getWorldPosition(LOOKED)) * Math.tan(camera.fov * PI / 360) < CLOSE * 0.38
      plain.visible = !close.visible
    },
  }
}
const LOOKED = new THREE.Vector3()
export const REPLACED = ['bagrope', 'bagfish']
