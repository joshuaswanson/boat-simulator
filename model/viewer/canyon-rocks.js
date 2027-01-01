import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { FALLS, TILE, bankAt, bedAt, centre, groundAt, halfWidth, nearest, rocks } from './canyon-land.js'
import { chance, noise } from './land-noise.js'

const SHAPES = 4, NEAR = 46, FAR = 260, MOVED = 5
const grain = (x, y, z, seed) => (noise(x + 50, y + 50, 1000, 1000, seed) + noise(y + 50, z + 50, 1000, 1000, seed + 1) + noise(z + 50, x + 50, 1000, 1000, seed + 2)) / 3

/** a boulder broken along flat faces, whose edges the river has worn */
function boulder(seed, detail) {
  const random = chance(900 + seed), faces = Array.from({ length: 13 }, () => { const a = 6.283 * random(), y = 2 * random() - 1, r = Math.sqrt(1 - y * y); return [r * Math.cos(a), y, r * Math.sin(a), 0.66 + 0.24 * random()] })
  const whole = new THREE.IcosahedronGeometry(1, detail)
  for (const name of ['normal', 'uv']) whole.deleteAttribute(name)
  const geometry = mergeVertices(whole), { position } = geometry.attributes, p = new THREE.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).normalize()
    let sum = 0
    for (const [x, y, z, far] of faces) { const toward = p.x * x + p.y * y + p.z * z; if (toward > 0.05) sum += (toward / far) ** 14 }
    const reach = Math.min(sum ** (-1 / 14), 1.15)
    p.multiplyScalar(reach * (1 + 0.16 * (grain(3 * p.x, 3 * p.y, 3 * p.z, seed * 9) - 0.5) + 0.09 * (grain(8 * p.x, 11 * p.y, 8 * p.z, seed * 9 + 4) - 0.5)))
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geometry.computeVertexNormals()
  return geometry
}

/** how far the ground falls away beneath a rock of this size */
function overhang(x, z, size) {
  const reach = Math.max(size, 0.6)
  let lowest = Infinity
  for (let k = 0; k < 8; k++) lowest = Math.min(lowest, groundAt(x + reach * Math.cos(0.785 * k), z + reach * Math.sin(0.785 * k)))
  return Math.max(groundAt(x, z) - lowest, 0) * size / reach
}

function strewn() {
  const random = chance(4711), all = []
  const add = (x, y, z, size, squat, sunk) => all.push({ x, z, y, size, squat, sunk, turn: 6.283 * random(), lean: 0.5 * (random() - 0.5), shape: Math.floor(SHAPES * random()) })
  for (const { x, z, girth, high } of rocks) all.push({ x, z, y: bedAt(x, z) - high, size: 1.42 * girth, tall: 1.18 * high, turn: 6.283 * random(), lean: 0, shape: Math.floor(SHAPES * random()) })
  for (let k = 0; k < 14000; k++) {
    const x = TILE * random(), side = random() < 0.5 ? -1 : 1, off = halfWidth(x) - 0.8 + 13 * random() ** 1.5, slope = (centre(x + 1) - centre(x - 1)) / 2, z = centre(x) + side * off * Math.hypot(1, slope)
    if (noise(x / 16, side * 3 + 9, 48, 64, 5) < 0.34 + 0.25 * random() ) continue
    const size = 0.16 + 1.5 * random() ** 4, falls = overhang(x, z, size)
    if (falls < 0.5 * size) add(x, groundAt(x, z) - 0.5 * falls, z, size, 0.6 + 0.35 * random(), 0.25)
  }
  for (let k = 0; k < 9000; k++) {
    const x = TILE * random(), side = random() < 0.5 ? -1 : 1, heap = noise(x / 9, side * 5 + 20, 86, 64, 15), slope = (centre(x + 1) - centre(x - 1)) / 2
    if (heap < 0.30 + 0.4 * random()) continue
    const size = 0.14 + (0.25 + 1.1 * heap) * random() ** 3, z = reaching(x, side, 0.45 - 1.5 * random() - 0.3 * size, slope)
    if (z) add(x, groundAt(x, z), z + side * 0.2 * size, size, 0.6 + 0.35 * random(), 0.44)
  }
  return all
}
/** where the bank climbs to a height above the water at its usual level */
function reaching(x, side, high, slope) {
  for (let off = 9; off < 21; off += 0.25) { const z = centre(x) + side * off * Math.hypot(1, slope); if (bankAt(x, z) > high) return z }
  return 0
}

/** the boulders in the rapids and the rubble along the banks */
export function createRocks(land, material) {
  const all = strewn(), fine = Array.from({ length: SHAPES }, (_, k) => boulder(k, 11)), plain = Array.from({ length: SHAPES }, (_, k) => boulder(k, 3))
  const meshes = [fine, plain].map((shapes, far) => shapes.map(geometry => {
    const mesh = new THREE.InstancedMesh(geometry, material, far ? 5200 : 700)
    Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0 })
    land.add(mesh)
    return mesh
  }))
  const matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), tip = new THREE.Euler(), last = new THREE.Vector2(Infinity, Infinity)
  return {
    meshes: meshes.flat(),
    /** (x, z) is where they are seen from, and `lap` the tile the land is drawn from */
    settle(x, z, lap) {
      if (Math.hypot(x - last.x, z - last.y) < MOVED) return
      last.set(x, z)
      for (const mesh of meshes.flat()) mesh.count = 0
      for (const one of all) {
        const dx = nearest(one.x - x), far = Math.hypot(dx, one.z - z), close = far < (one.tall ? NEAR + 12 * one.size : Math.min(8 + 26 * one.size, NEAR))
        if (far > FAR || far > 70 + 260 * one.size) continue
        const mesh = meshes[close ? 0 : 1][one.shape], drop = FALLS * (Math.round((x + dx - one.x) / TILE) - lap)
        if (mesh.count === mesh.instanceMatrix.count) continue
        const tall = one.tall ?? one.size * one.squat
        at.set(x + dx - lap * TILE, one.y - drop + (one.tall ? 0.05 * tall : tall * (0.42 - one.sunk)), one.z)
        mesh.setMatrixAt(mesh.count++, matrix.compose(at, turn.setFromEuler(tip.set(one.lean, one.turn, one.lean * 0.7)), size.set(one.size, tall, one.size)))
      }
      for (const mesh of meshes.flat()) mesh.instanceMatrix.needsUpdate = true
    },
  }
}
