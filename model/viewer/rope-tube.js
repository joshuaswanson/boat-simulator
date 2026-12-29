import * as THREE from 'three'

/** a rope drawn as a smooth tube through `at`, a line of points that its owner moves; `lay(along, turn)` gives each spot its place in the rope's own pattern */
export function createTube(at, material, { link, thick, lit, lay, smooth = 3, sides = 7, pointed = false }) {
  const rings = (at.length - 1) * smooth + 1, count = rings * (sides + 1)
  const position = new Float32Array(3 * count), normal = new Float32Array(3 * count), rest = new Float32Array(3 * count), uv = new Float32Array(2 * count), light = new Float32Array(2 * count), corners = []
  for (let i = 0, o = 0; i < rings; i++) for (let k = 0; k <= sides; k++, o++) {
    const along = i * link / smooth
    rest.set(lay(along, k / sides), 3 * o)
    uv.set([k / sides, along], 2 * o)
    light.set(lit, 2 * o)
    if (i < rings - 1 && k < sides) corners.push(o, o + 1, o + sides + 1, o + 1, o + sides + 2, o + sides + 1)
  }
  const round = Float32Array.from({ length: 2 * (sides + 1) }, (_, i) => (i % 2 ? Math.sin : Math.cos)(2 * Math.PI * (i >> 1) / sides))
  const geometry = new THREE.BufferGeometry()
  for (const [name, array, size] of [['position', position, 3], ['normal', normal, 3], ['rest', rest, 3], ['uv', uv, 2], ['uv1', light, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, size))
  geometry.setIndex(corners)
  const mesh = new THREE.Mesh(geometry, material)
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })

  function draw() {
    let sx = 0, sy = 1, sz = 0
    for (let i = 0, o = 0; i < rings; i++) {
      const k = Math.min(Math.floor(i / smooth), at.length - 2), t = i / smooth - k, radius = pointed && (i === 0 || i === rings - 1) ? 0 : thick
      const a = at[Math.max(k - 1, 0)], b = at[k], c = at[k + 1], d = at[Math.min(k + 2, at.length - 1)]
      const fa = t * (-1 + t * (2 - t)) / 2, fb = 1 + t * t * (3 * t - 5) / 2, fc = t * (1 + t * (4 - 3 * t)) / 2, fd = t * t * (t - 1) / 2
      const ga = (-1 + t * (4 - 3 * t)) / 2, gb = t * (9 * t - 10) / 2, gc = (1 + t * (8 - 9 * t)) / 2, gd = t * (3 * t - 2) / 2
      const px = fa * a.x + fb * b.x + fc * c.x + fd * d.x, py = fa * a.y + fb * b.y + fc * c.y + fd * d.y, pz = fa * a.z + fb * b.z + fc * c.z + fd * d.z
      let wx = ga * a.x + gb * b.x + gc * c.x + gd * d.x, wy = ga * a.y + gb * b.y + gc * c.y + gd * d.y, wz = ga * a.z + gb * b.z + gc * c.z + gd * d.z
      const pace = 1 / Math.max(Math.sqrt(wx * wx + wy * wy + wz * wz), 1e-9)
      wx *= pace; wy *= pace; wz *= pace
      let along = sx * wx + sy * wy + sz * wz
      sx -= wx * along; sy -= wy * along; sz -= wz * along
      if (sx * sx + sy * sy + sz * sz < 1e-4) {
        along = wy * wx + wz * wy + wx * wz
        sx = wy - wx * along; sy = wz - wy * along; sz = wx - wz * along
      }
      const even = 1 / Math.sqrt(sx * sx + sy * sy + sz * sz)
      sx *= even; sy *= even; sz *= even
      const ox = wy * sz - wz * sy, oy = wz * sx - wx * sz, oz = wx * sy - wy * sx
      for (let j = 0; j <= sides; j++, o += 3) {
        const x = sx * round[2 * j] + ox * round[2 * j + 1], y = sy * round[2 * j] + oy * round[2 * j + 1], z = sz * round[2 * j] + oz * round[2 * j + 1]
        normal[o] = x; normal[o + 1] = y; normal[o + 2] = z
        position[o] = px + radius * x; position[o + 1] = py + radius * y; position[o + 2] = pz + radius * z
      }
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true
  }

  return { mesh, draw }
}
