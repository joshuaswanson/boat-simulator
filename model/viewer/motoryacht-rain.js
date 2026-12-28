import * as THREE from 'three'

const CELL = 0.3, LEVEL = 0.07

function trianglesOf(mesh, visit) {
  const { index, attributes: { position } } = mesh.geometry, corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let i = 0; i < index.count; i += 3) {
    corners.forEach((corner, k) => corner.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(mesh.matrixWorld))
    visit(corners)
  }
}

function tops(yacht) {
  const box = new THREE.Box3().setFromObject(yacht), wide = Math.ceil((box.max.x - box.min.x) / CELL), deep = Math.ceil((box.max.z - box.min.z) / CELL), top = new Float32Array(wide * deep).fill(-Infinity)
  yacht.traverse(mesh => {
    if (mesh.isMesh) trianglesOf(mesh, ([a, b, c]) => {
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z), span = axis => [Math.min(a[axis], b[axis], c[axis]), Math.max(a[axis], b[axis], c[axis])]
      if (Math.abs(area) < 1e-6) return
      const [x0, x1] = span('x'), [z0, z1] = span('z')
      for (let j = Math.ceil((z0 - box.min.z) / CELL); j <= (z1 - box.min.z) / CELL; j++) for (let i = Math.ceil((x0 - box.min.x) / CELL); i <= (x1 - box.min.x) / CELL; i++) {
        if (i >= wide || j >= deep) continue
        const x = box.min.x + i * CELL, z = box.min.z + j * CELL, u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area, v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area
        if (u >= 0 && v >= 0 && u + v <= 1) top[j * wide + i] = Math.max(top[j * wide + i], a.y + u * (b.y - a.y) + v * (c.y - a.y))
      }
    })
  })
  return { top, wide, deep, at: (i, j) => [box.min.x + i * CELL, top[j * wide + i], box.min.z + j * CELL] }
}

function levelRoofs(yacht) {
  const { top, wide, deep, at } = tops(yacht), position = [], normal = [], index = []
  for (let j = 0; j < deep - 1; j++) for (let i = 0; i < wide - 1; i++) {
    const corners = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], heights = corners.map(([u, v]) => top[v * wide + u])
    if (!(Math.max(...heights) - Math.min(...heights) < LEVEL)) continue
    const first = position.length / 3
    for (const [u, v] of corners) {
      position.push(...at(u, v))
      normal.push(0, 127, 0, 0)
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  const roofs = new THREE.BufferGeometry()
  roofs.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  roofs.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(normal), 4, true))
  roofs.setIndex(index)
  return roofs
}

function lookingOut(panes, wipers, floor) {
  const position = [], place = [], edge = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3(), { foot, rake } = wipers?.screen ?? {}, low = wipers && floor + foot[1]
  for (const pane of panes) trianglesOf(pane, corners => {
    out.crossVectors(edge.subVectors(corners[1], corners[0]), across.subVectors(corners[2], corners[0])).normalize()
    const ahead = wipers && out.x > 0.6 && Math.abs(out.z) < 0.2
    across.set(-out.z, 0, out.x).normalize()
    up.crossVectors(across, out).normalize()
    if (up.y < 0) up.negate()
    for (const corner of corners) {
      position.push(corner.x + out.x * 0.004, corner.y + out.y * 0.004, corner.z + out.z * 0.004)
      place.push(...ahead ? [1000, (corner.y - low) / Math.cos(rake), corner.z] : [corner.dot(across), corner.dot(up), 0])
    }
  })
  const glass = new THREE.BufferGeometry()
  glass.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  glass.setAttribute('place', new THREE.Float32BufferAttribute(place, 3))
  return glass
}

export const createWalls = (yacht, panes, wipers, floor) => ({ roofs: levelRoofs(yacht), glass: lookingOut(panes, wipers, floor) })
