import * as THREE from 'three'

const SHEET = 32

/** ropes and spars laid afresh each frame along paths of points */
export class Tubes {
  constructor(counts, material, girth = 0, sides = 7) {
    this.girth = girth
    this.sides = sides
    const rings = counts.reduce((a, b) => a + b, 0), index = [], uv = []
    let base = 0
    this.starts = counts.map(count => {
      const first = base
      for (let i = 0; i < count; i++) for (let k = 0; k <= sides; k++) {
        uv.push(i, girth ? 1 - girth * k / sides / SHEET : k / sides)
        const a = base + i * (sides + 1) + k
        if (i < count - 1 && k < sides) index.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1)
      }
      base += count * (sides + 1)
      return first
    })
    this.counts = counts
    const geometry = this.geometry = new THREE.BufferGeometry()
    for (const name of ['position', 'normal']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(rings * (sides + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geometry.setIndex(index)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  lay(n, pointAt, radiusAt) {
    const { position, normal, uv } = this.geometry.attributes, { sides } = this, count = this.counts[n], points = this.points ??= Array.from({ length: 256 }, () => new THREE.Vector3())
    for (let i = 0; i < count; i++) pointAt(i / (count - 1), points[i], i)
    SIDE.set(0, 1, 0)
    let run = 0
    for (let i = 0; i < count; i++) {
      TANGENT.subVectors(points[Math.min(i + 1, count - 1)], points[Math.max(i - 1, 0)]).normalize()
      SIDE.addScaledVector(TANGENT, -SIDE.dot(TANGENT))
      if (SIDE.lengthSq() < 0.05) SIDE.set(TANGENT.y, -TANGENT.x, 0.01)
      SIDE.normalize()
      OTHER.crossVectors(TANGENT, SIDE)
      if (i) run += points[i].distanceTo(points[i - 1])
      const r = radiusAt(i / (count - 1), i)
      for (let k = 0; k <= sides; k++) {
        const a = 2 * Math.PI * k / sides, c = Math.cos(a), s = Math.sin(a), at = this.starts[n] + i * (sides + 1) + k
        const x = SIDE.x * c + OTHER.x * s, y = SIDE.y * c + OTHER.y * s, z = SIDE.z * c + OTHER.z * s
        position.setXYZ(at, points[i].x + x * r, points[i].y + y * r, points[i].z + z * r)
        normal.setXYZ(at, x, y, z)
        uv.setX(at, this.girth ? 0.5 + run / SHEET : run)
      }
    }
  }

  done() { for (const name of ['position', 'normal', 'uv']) this.geometry.attributes[name].needsUpdate = true }
}
const TANGENT = new THREE.Vector3(), SIDE = new THREE.Vector3(), OTHER = new THREE.Vector3()
