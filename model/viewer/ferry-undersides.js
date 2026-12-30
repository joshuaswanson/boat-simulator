import * as THREE from 'three'

const STATIONS = 26, ACROSS = 21, ROUND = 9, ROUGH = 0.72, UNDER = 0.5, RECESS = 0.11
const { clamp, lerp, smoothstep } = THREE.MathUtils

/** gathers loose shapes into one plain, unindexed geometry */
class Shapes {
  constructor() { Object.assign(this, { points: [], normals: [], finish: [] }) }

  add(geometry, metal = 0, rough = ROUGH) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry, { position, normal } = flat.attributes
    this.points.push(...position.array)
    this.normals.push(...normal.array)
    for (let i = 0; i < position.count; i++) this.finish.push(rough, metal, UNDER, 1)
  }

  sheet(rows, towards, metal, rough) {
    const long = rows[0].length, geometry = new THREE.BufferGeometry(), index = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    const [r, k] = [rows.length >> 1, long >> 1], turned = a.subVectors(rows[r - 1][k], rows[r][k]).cross(b.subVectors(rows[r][k - 1], rows[r][k])).dot(c.subVectors(towards, rows[r][k])) < 0
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat().flatMap(p => [p.x, p.y, p.z]), 3))
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < long - 1; j++) {
      const o = i * long + j, quad = [o, o + 1, o + long + 1, o, o + long + 1, o + long]
      index.push(...turned ? quad.reverse() : quad)
    }
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    this.add(geometry, metal, rough)
  }

  pipe(path, radius, metal, rough) { this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.2), 10 * path.length, radius, 8), metal, rough) }

  barrel([ax, ay, az], [bx, by, bz], radius, metal, rough) {
    const from = new THREE.Vector3(ax, ay, az), way = new THREE.Vector3(bx, by, bz).sub(from), long = way.length(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())
    this.add(new THREE.CapsuleGeometry(radius, Math.max(long - 2 * radius, 0.01), 4, 12).applyQuaternion(turn).translate(...from.addScaledVector(way, 0.5).toArray()), metal, rough)
  }

  /** a pressed pan with rounded corners, narrowing towards the ground */
  pan([x, y, z], [w, h, d], metal, rough) {
    const inset = Math.min(w, d) * 0.12, corner = Math.min(w, d) * 0.2, out = new THREE.Shape(), [a, b] = [w / 2 - inset, d / 2 - inset]
    out.moveTo(-a + corner, -b).lineTo(a - corner, -b).quadraticCurveTo(a, -b, a, -b + corner).lineTo(a, b - corner).quadraticCurveTo(a, b, a - corner, b).lineTo(-a + corner, b).quadraticCurveTo(-a, b, -a, b - corner).lineTo(-a, -b + corner).quadraticCurveTo(-a, -b, -a + corner, -b)
    const bevel = Math.min(h * 0.6, 0.05)
    this.add(new THREE.ExtrudeGeometry(out, { depth: h - bevel, bevelThickness: bevel, bevelSize: inset, bevelOffset: 0, bevelSegments: 4, curveSegments: 5, steps: 1 }).rotateX(Math.PI / 2).translate(x, y + h / 2, z), metal, rough)
  }

  done() {
    const geometry = new THREE.BufferGeometry(), count = this.points.length / 3
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.finish, 4))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2))
    geometry.setIndex(Array.from({ length: count }, (_, i) => i))
    return geometry
  }
}

const pointsOf = mesh => {
  const { position } = mesh.geometry.attributes
  return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld))
}

function wheelsOf(mesh) {
  const points = pointsOf(mesh), middle = points.reduce((sum, p) => sum + p.x, 0) / points.length
  return [-1, 1].flatMap(end => [-1, 1].map(side => {
    const box = new THREE.Box3().setFromPoints(points.filter(p => (p.x - middle) * end > 0 && p.z * side > 0)), radius = (box.max.y - box.min.y) / 2
    return { x: (box.min.x + box.max.x) / 2, y: box.min.y + radius, side, radius, inner: Math.min(Math.abs(box.min.z), Math.abs(box.max.z)) }
  }))
}

function outlineOf(shell) {
  const points = pointsOf(shell).filter(p => p.y < 0.95), from = Math.min(...points.map(p => p.x)) + 0.14, to = Math.max(...points.map(p => p.x)) - 0.14, middle = (from + to) / 2, skirt = points.filter(p => p.y < 0.55)
  const stations = Array.from({ length: STATIONS }, (_, i) => {
    const x = lerp(from, to, i / (STATIONS - 1)), near = points.filter(p => Math.abs(p.x - x) < 0.16), outward = Math.sign(x - middle), wide = Math.max(0.4, ...near.map(p => Math.abs(p.z))), beyond = Math.max(0.3, ...skirt.filter(p => (p.x - x) * outward > 0).map(p => Math.abs(p.z))), edge = near.filter(p => Math.abs(p.z) > 0.75 * wide)
    return { x, wide, floor: Math.min(wide - 0.05, beyond - 0.10), low: edge.length ? Math.min(...edge.map(p => p.y)) : undefined }
  })
  const usual = stations.map(s => s.low).filter(y => y !== undefined).sort((a, b) => a - b)[Math.floor(0.4 * STATIONS)]
  return stations.map((s, i) => ({ ...s, low: clamp(s.low ?? usual, usual - 0.05, usual + 0.12) + (i && i < STATIONS - 1 ? 0.03 : 0.07) }))
}

/** height of the body's lowest surface over a spot, or undefined where it is open from below */
function lowestOver(mesh) {
  const points = pointsOf(mesh), { index } = mesh.geometry
  return (x, z) => {
    let lowest
    for (let i = 0; i < index.count; i += 3) {
      const a = points[index.getX(i)], b = points[index.getX(i + 1)], c = points[index.getX(i + 2)], area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
      if (Math.abs(area) < 1e-9) continue
      const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area, v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
      if (u < 0 || v < 0 || u + v > 1) continue
      const y = a.y + u * (b.y - a.y) + v * (c.y - a.y)
      if (lowest === undefined || y < lowest) lowest = y
    }
    return lowest
  }
}

/** what a car shows when it rolls over: its floor, wheel arches, exhaust, axles and tank, fitted to its own body and wheels */
export function underside(shell, wheelMesh, detailed) {
  const shapes = new Shapes(), outline = outlineOf(shell), wheels = wheelsOf(wheelMesh), below = new THREE.Vector3(0, -50, 0), [rear, front] = [wheels[0], wheels[2]], floor = outline[STATIONS >> 1].low + RECESS
  const tunnel = z => 0.11 * Math.exp(-((z / 0.16) ** 4)), beside = x => wheels.find(w => Math.abs(w.x - x) < w.radius + 0.09)
  const stations = [...outline, ...[rear, front].flatMap(w => [-1, 1].flatMap(end => [0.085, 0.095].map(off => {
    const x = w.x + end * (w.radius + off), near = outline.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)
    return { ...near, x }
  })))].filter(s => s.x >= outline[0].x && s.x <= outline.at(-1).x).sort((a, b) => a.x - b.x)
  shapes.sheet(stations.map(({ x, wide, low, floor: across }) => {
    const wheel = beside(x), half = wheel ? Math.min(wheel.inner - 0.03, wide) : across
    return Array.from({ length: ACROSS }, (_, k) => { const z = half * (2 * k / (ACROSS - 1) - 1); return new THREE.Vector3(x, low + tunnel(z) + RECESS * smoothstep(half - Math.abs(z), 0, 0.12) * (0.92 + 0.08 * Math.cos(9 * x)), z) })
  }), below)
  for (const { x, y, side, radius, inner } of wheels) {
    const wide = outline.reduce((a, b) => Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a).wide - 0.04, r = radius + 0.085, hub = new THREE.Vector3(x, y, side * (inner + wide) / 2)
    const lowNear = at => outline.reduce((a, b) => Math.abs(b.x - at) < Math.abs(a.x - at) ? b : a).low, meets = end => Math.asin(clamp((lowNear(x + end * (r + 0.05)) - y) / r, -0.25, 0.6))
    const arc = z => Array.from({ length: ROUND + 4 }, (_, k) => { const a = lerp(meets(1), Math.PI - meets(-1), k / (ROUND + 3)); return new THREE.Vector3(x + r * Math.cos(a), y + r * Math.sin(a), side * z) })
    const mouth = arc(inner - 0.03)
    shapes.sheet([mouth, arc(wide)], hub)
    shapes.sheet([mouth, mouth.map(() => new THREE.Vector3(x, y, side * (inner - 0.03)))], hub)
  }
  if (!detailed) return shapes.done()
  const track = front.inner - 0.02, lowest = lowestOver(shell)
  const panAt = (x, z) => Math.min(floor, lowest(x, z) ?? floor)
  const pan = [0.2, 0.4, 0.6, 0.8].flatMap(k => [-0.3, 0.3].map(z => panAt(lerp(rear.x, front.x, k), z))).sort((a, b) => a - b)[4]
  for (const { x, y, inner, radius } of [rear, front]) {
    shapes.barrel([x, y, -inner], [x, y, inner], 0.036, 0.5, 0.55)
    if (y - 0.05 < panAt(x, 0)) shapes.barrel([x, y - 0.02, -0.12], [x, y - 0.02, 0.14], 0.12, 0.5, 0.5)
    for (const side of [-1, 1]) {
      shapes.barrel([x + 0.42 * Math.sign(front.x - x || -1), pan - 0.03, side * (inner - 0.24)], [x, y - 0.07, side * (inner - 0.03)], 0.026, 0.3, 0.6)
      shapes.barrel([x - 0.10, y - 0.06, side * (inner - 0.10)], [x - 0.10, y + 0.7 * radius, side * (inner - 0.13)], 0.030, 0.3, 0.6)
    }
  }
  shapes.barrel([rear.x + 0.12, rear.y, 0], [front.x - 0.55, pan - 0.03, 0], 0.036, 0.6, 0.45)
  shapes.pan([front.x + 0.06, pan - 0.015, 0.02], [0.60, 0.10, 0.46], 0.4, 0.5)
  shapes.barrel([front.x - 0.28, pan + 0.01, 0], [front.x - 0.92, pan + 0.02, 0], 0.13, 0.5, 0.5)
  shapes.pan([rear.x + 0.60, pan - 0.015, -0.36], [0.66, 0.09, 0.62], 0.0, 0.6)
  for (const side of [-1, 1]) shapes.pan([(rear.x + front.x) / 2, pan - 0.03, side * (track - 0.14)], [front.x - rear.x - 1.15, 0.07, 0.085], 0.0, 0.7)
  const tail = outline[0].x - 0.06, pipe = pan - 0.035
  shapes.pipe([[front.x - 0.1, pipe - 0.02, 0.20], [front.x - 0.7, pipe, 0.19], [rear.x + 0.75, pipe, 0.20], [rear.x + 0.30, pipe, 0.27], [rear.x - 0.25, pipe, 0.32], [tail, pipe + 0.03, 0.44]], 0.027, 0.8, 0.45)
  shapes.barrel([rear.x + 1.35, pipe, 0.20], [rear.x + 0.92, pipe, 0.20], 0.075, 0.8, 0.45)
  shapes.barrel([rear.x - 0.55, pipe + 0.02, 0.08], [rear.x - 0.55, pipe + 0.02, 0.60], 0.095, 0.8, 0.45)
  return shapes.done()
}
