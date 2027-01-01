import * as THREE from 'three'
import { OPENED_GLSL } from './canyon-stone.js'
import { CENTRE_GLSL } from './canyon-wash.js'
import { FALLS, TILE, centre, groundAt, halfWidth, nearest, surfaceAt } from './canyon-land.js'
import { chance, noise } from './land-noise.js'

const KINDS = 5, NEAR = 120, MOVED = 5, MOST = 900

/** thin curved blades, each tapering to a point, gathered into one plant */
function grow(blades) {
  const at = [], hue = [], sway = [], index = []
  for (const { from, to, sag, wide, tint, parts = 3 } of blades) {
    const first = at.length / 3, side = new THREE.Vector3(to.z - from.z, 0, from.x - to.x)
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
    side.setLength(wide)
    for (let k = 0; k <= parts; k++) {
      const u = k / parts, x = from.x + (to.x - from.x) * u, y = from.y + (to.y - from.y) * u + sag * 4 * u * (1 - u), z = from.z + (to.z - from.z) * u, w = Math.sqrt(Math.max(1 - u * u, 0.02))
      for (const s of [-1, 1]) { at.push(x + s * w * side.x, y, z + s * w * side.z); hue.push(...tint.map(c => c * (0.55 + 0.45 * Math.min(y * 1.4 + 0.25, 1)))); sway.push(Math.max(y, 0) ** 1.5) }
      if (k < parts) { const o = first + 2 * k; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) }
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(hue, 3))
  geometry.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const { normal } = geometry.attributes
  for (let i = 0; i < normal.count; i++) { const x = normal.getX(i), y = Math.abs(normal.getY(i)) + 0.9, z = normal.getZ(i), l = Math.hypot(x, y, z); normal.setXYZ(i, x / l, y / l, z / l) }
  return geometry
}
const V = (x, y, z) => new THREE.Vector3(x, y, z)
/** willow and tamarisk: many wands from one root, feathered with narrow leaves */
function bush(seed, high, leaf, bark) {
  const random = chance(seed), blades = []
  for (let k = 0; k < 34; k++) {
    const a = 6.283 * random(), lean = 0.25 + 0.75 * random(), long = high * (0.55 + 0.45 * random()), tip = V(Math.cos(a) * lean * long * 0.62, long * (1 - 0.25 * lean), Math.sin(a) * lean * long * 0.62), root = V(0.12 * Math.cos(a), -0.1, 0.12 * Math.sin(a))
    blades.push({ from: root, to: tip, sag: 0.08 * long, wide: 0.010, tint: bark })
    for (let q = 0; q < 26; q++) {
      const u = 0.22 + 0.78 * random(), p = root.clone().lerp(tip, u), b = 6.283 * random(), far = (0.07 + 0.13 * random()) * (1.25 - 0.5 * u)
      p.y += 0.08 * long * 4 * u * (1 - u)
      const shade = 0.7 + 0.6 * random()
      blades.push({ from: p, to: V(p.x + far * Math.cos(b), p.y + far * (0.2 + 0.9 * random()), p.z + far * Math.sin(b)), sag: 0.01, wide: 0.0085 + 0.007 * random(), tint: leaf.map(c => c * shade), parts: 2 })
    }
  }
  return grow(blades)
}
function tuft(seed, high, tint) {
  const random = chance(seed)
  return grow(Array.from({ length: 150 }, () => {
    const a = 6.283 * random(), r = 0.09 * Math.sqrt(random()), out = (0.15 + 0.55 * random()) * high, shade = 0.7 + 0.6 * random()
    return { from: V(r * Math.cos(a), -0.05, r * Math.sin(a)), to: V((r + out) * Math.cos(a + 0.4 * (random() - 0.5)), high * (0.45 + 0.55 * random()), (r + out) * Math.sin(a)), sag: 0.10 * high, wide: 0.0045, tint: tint.map(c => c * shade) }
  }))
}

const time = { value: 0 }
/** what finds water between the rocks */
export function createPlants(land, sight) {
  const shapes = [bush(1, 2.3, [0.17, 0.235, 0.085], [0.16, 0.085, 0.05]), bush(2, 1.6, [0.23, 0.27, 0.13], [0.20, 0.11, 0.07]), bush(3, 0.9, [0.30, 0.31, 0.20], [0.22, 0.16, 0.11]), tuft(4, 0.75, [0.42, 0.35, 0.16]), tuft(5, 0.5, [0.30, 0.34, 0.12])]
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, sight, { uSways: time })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; uniform float uSways; ' + CENTRE_GLSL + OPENED_GLSL)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec2 o = instanceMatrix[3].xz; float g = sin(uSways * 1.3 + o.x * 0.31) * 0.6 + sin(uSways * 3.1 + o.y * 0.7 + position.y * 2.0) * 0.3; transformed.x += 0.035 * sway * g; transformed.z += 0.02 * sway * sin(uSways * 2.3 + o.x); }
        if (uOpened.x + uOpened.y > 0.0 && instanceMatrix[3].y + ${(FALLS / TILE).toFixed(6)} * instanceMatrix[3].x > 1.3) transformed *= 1.0 - opened_(instanceMatrix[3].xyz, -(modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0)).z, uPast);`)
  }
  const meshes = shapes.map(geometry => {
    const mesh = new THREE.InstancedMesh(geometry, material, MOST)
    Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, count: 0 })
    land.add(mesh)
    return mesh
  })
  const random = chance(2024), all = []
  for (let k = 0; k < 16000 && all.length < 4200; k++) {
    const x = TILE * random(), side = random() < 0.5 ? -1 : 1, off = halfWidth(x) + 0.6 + 15 * random() ** 1.3, z = centre(x) + side * off * Math.hypot(1, (centre(x + 1) - centre(x - 1)) / 2), y = groundAt(x, z)
    const steep = Math.hypot(groundAt(x + 0.6, z) - groundAt(x - 0.6, z), groundAt(x, z + 0.6) - groundAt(x, z - 0.6)) / 1.2, above = y - surfaceAt(x, z), lush = noise(x / 14, side * 2 + 5, 55, 64, 12)
    if (steep > 0.85 || above < 0.5 || above > 26 || lush < 0.38 + 0.3 * random() * Math.min(above / 5, 1)) continue
    const kind = above < 4 && random() < 0.5 ? Math.floor(2 * random()) : 2 + Math.floor(3 * random())
    all.push({ x, y: y - 0.03, z, kind, size: 0.6 + 0.7 * random(), turn: 6.283 * random() })
  }
  const last = new THREE.Vector2(Infinity, Infinity), matrix = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
  return {
    meshes, many: all.length,
    settle(x, z, lap, dt) {
      time.value += dt
      if (Math.hypot(x - last.x, z - last.y) < MOVED) return
      last.set(x, z)
      for (const mesh of meshes) mesh.count = 0
      for (const one of all) {
        const dx = nearest(one.x - x), far = Math.hypot(dx, one.z - z), mesh = meshes[one.kind]
        if (far > (one.kind > 2 ? 0.6 : 1) * NEAR || mesh.count === MOST) continue
        at.set(x + dx - lap * TILE, one.y - FALLS * (Math.round((x + dx - one.x) / TILE) - lap), one.z)
        mesh.setMatrixAt(mesh.count++, matrix.compose(at, turn.setFromAxisAngle(UP, one.turn), size.setScalar(one.size)))
      }
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true
    },
  }
}
