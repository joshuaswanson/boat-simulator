import * as THREE from 'three'
import { dent, undent } from './dents.js'

const MOST = 14, SHOWS_FROM = 0.02
/** the bare colour of each stuff, how it dents and frays, and how far it folds before it breaks */
const OF = { wood: { raw: 0x9a6a3c, dents: 0.2, frays: 1, folds: 0.55 }, plastic: { raw: 0xd9dcd6, dents: 0.45, frays: 0.55, folds: 0.7, crazes: 1 }, steel: { raw: 0x77726c, dents: 1, frays: 0.12, folds: 1 }, bark: { raw: 0xb98a52, dents: 0.25, frays: 1, folds: 0, solid: 1 } }
const CRUMPLES_FROM = 0.06, DEEPEST = 1.7, TALLEST = 4

/** cuts a polygon off where `side` of it, along one axis, lies beyond the reach of the blow */
function trimmed(polygon, axis, side, reach) {
  const kept = [], past = v => v.p.getComponent(axis) * side - reach
  polygon.forEach((v, i) => {
    const w = polygon[(i + 1) % polygon.length], a = past(v), b = past(w)
    if (a <= 0) kept.push(v)
    if (a <= 0 !== b <= 0) { const t = a / (a - b); kept.push({ p: v.p.clone().lerp(w.p, t), n: v.n.clone().lerp(w.n, t) }) }
  })
  return kept
}

function woundOf({ raw, dents, frays, solid = 0, crazes = 0 }, severity, raked, seed) {
  const material = new THREE.MeshStandardMaterial({ color: raw, roughness: 0.72, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })
  material.customProgramCacheKey = () => 'wound'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uSeverity: { value: severity }, uSeed: { value: seed }, uRaked: { value: raked }, uDents: { value: dents }, uFrays: { value: frays }, uSolid: { value: solid }, uCrazes: { value: crazes } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 blow;\nvarying vec3 vBlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlow = blow;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vBlow;
        uniform float uSeverity, uRaked, uSeed, uDents, uFrays, uSolid, uCrazes;
        float inside_ = 0.0;
        float hash_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453); }
        float soft_(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash_(i), hash_(i + vec2(1, 0)), f.x), mix(hash_(i + vec2(0, 1)), hash_(i + 1.0), f.x), f.y);
        }`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec2 q = vBlow.xy;
          float a = atan(q.y, q.x), r = length(q * vec2(1.0, 1.35)), rough_ = soft_(q * 5.0 + 3.0) * 0.6 + soft_(q * 13.0) * 0.4;
          float fibres = soft_(vec2(q.x * 3.0, q.y * 26.0)), torn = r + (rough_ - 0.5) * 0.34 + uFrays * (fibres - 0.5) * 0.30, hole = smoothstep(0.35, 1.15, uSeverity) * 0.62;
          float turned = a * 1.11408 + 0.55 * sin(a + uSeed) + 0.45 * sin(2.0 * a + 1.7 * uSeed) + 0.9 * soft_(q * 3.0) * r, spoke = mod(floor(turned), 7.0), crack = abs(fract(turned) - 0.5) * r, reach = 0.15 + 0.80 * hash_(vec2(spoke, 4.0));
          float split = step(0.5, uFrays) * (1.0 - uCrazes) * step(0.80, soft_(vec2(q.x * 1.6, q.y * 15.0) + 4.0)) * step(r, 0.45 + 0.5 * rough_) * step(abs(fract(q.y * 7.5 + 0.5 * soft_(q * vec2(2.0, 5.0))) - 0.5), 0.07);
          float cracked = max(split, uCrazes * step(crack, 0.008 * (1.1 - r))) * step(0.12, uSeverity) * step(r, reach), scraped = step(0.62 - 0.12 * uSeverity - 0.08 * uRaked, soft_(vec2(q.x * 2.2, q.y * 34.0)) * (1.15 - r) + 0.10 * rough_);
          float open_ = step(torn, hole) * step(0.01, hole), rim = step(torn, hole + 0.10 + 0.14 * uFrays) * step(0.01, hole);
          if (open_ + rim + cracked + scraped < 0.5 || r > 1.0) discard;
          vec3 bare = diffuseColor.rgb * (0.62 + 0.55 * mix(rough_, fibres, uFrays));
          diffuseColor.rgb = mix(bare, bare * 0.45, scraped * (1.0 - rim) * 0.6);
          if (cracked > 0.5 && rim < 0.5) diffuseColor.rgb = vec3(0.016);
          if (open_ > 0.5 && uSolid < 0.5) {
            float ribs = step(0.82, abs(sin(q.x * 9.0 + 1.0))) * step(0.2, hole - torn);
            diffuseColor.rgb = vec3(0.010, 0.009, 0.008) + ribs * 0.020;
            inside_ = 1.0;
          }
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 1.0, inside_);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + uDents * (vec3(soft_(vBlow.xy * 6.0), soft_(vBlow.xy * 6.0 + 9.0), 0.5) - 0.5) * 1.3 * (1.0 - inside_));')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 1.0 - inside_; reflectedLight.directSpecular *= 1.0 - inside_;')
  }
  return material
}

const plain = from => {
  const { array, itemSize, count, normalized, isInterleavedBufferAttribute } = from
  if (!isInterleavedBufferAttribute && !normalized) return Float32Array.from(array)
  const all = new Float32Array(itemSize * count)
  for (let i = 0; i < count; i++) for (let k = 0; k < itemSize; k++) all[itemSize * i + k] = from.getComponent(i, k)
  return all
}

/** every point of an attribute as the matrix carries it, three numbers each */
function carried(position, { elements: e }) {
  const from = plain(position), size = position.itemSize, all = new Float64Array(3 * position.count)
  for (let i = 0, k = 0, o = 0; i < position.count; i++, k += size) {
    const x = from[k], y = from[k + 1], z = from[k + 2]
    all[o++] = e[0] * x + e[4] * y + e[8] * z + e[12]
    all[o++] = e[1] * x + e[5] * y + e[9] * z + e[13]
    all[o++] = e[2] * x + e[6] * y + e[10] * z + e[14]
  }
  return all
}

/** The same surface in smaller triangles wherever `near` says so: an edge is split by its own ends alone, so neighbours stay joined. */
function finer(geometry, near, longest) {
  const { index, attributes } = geometry, names = Object.keys(attributes), read = names.map(name => attributes[name]), { position } = attributes, had = position.count, many = (index ?? position).count
  const added = names.map(() => []), halves = new Map(), value = (n, i, k) => i < had ? was[n][i * read[n].itemSize + k] : added[n][(i - had) * read[n].itemSize + k]
  const first = names.indexOf('position'), was = read.map(plain), places = was[first], place = (i, k) => i < had ? places[3 * i + k] : added[first][3 * (i - had) + k]
  let next = had
  const middle = (a, b) => {
    const key = Math.min(a, b) * 2 ** 26 + Math.max(a, b)
    if (halves.has(key)) return halves.get(key)
    read.forEach(({ itemSize }, n) => { for (let k = 0; k < itemSize; k++) added[n].push((value(n, a, k) + value(n, b, k)) / 2) })
    halves.set(key, next)
    return next++
  }
  const worst = (a, b, c) => {
    let at = -1, most = longest
    for (let k = 0; k < 3; k++) {
      const p = k === 0 ? a : k === 1 ? b : c, q = k === 0 ? b : k === 1 ? c : a, dx = place(p, 0) - place(q, 0), dy = place(p, 1) - place(q, 1), dz = place(p, 2) - place(q, 2), far = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (far > most && near((place(p, 0) + place(q, 0)) / 2, (place(p, 1) + place(q, 1)) / 2, (place(p, 2) + place(q, 2)) / 2, far)) { at = k; most = far }
    }
    return at
  }
  const split = (a, b, c, left, out) => {
    const at = left ? worst(a, b, c) : -1
    if (at < 0) return void out.push(a, b, c)
    const [p, q, r] = [[a, b, c], [b, c, a], [c, a, b]][at], m = middle(p, q)
    split(p, m, r, left - 1, out)
    split(m, q, r, left - 1, out)
  }
  const groups = geometry.groups.length ? geometry.groups : [{ start: 0, count: many, materialIndex: 0 }], made = new THREE.BufferGeometry(), runs = []
  for (const { start, count, materialIndex } of groups) {
    const same = [], cut = []
    for (let i = start; i < Math.min(start + count, many) - 2; i += 3) {
      const a = index ? index.getX(i) : i, b = index ? index.getX(i + 1) : i + 1, c = index ? index.getX(i + 2) : i + 2
      if (worst(a, b, c) < 0) same.push(a, b, c)
      else split(a, b, c, 14, cut)
    }
    runs.push({ same, cut, materialIndex })
  }
  const list = new Uint32Array(runs.reduce((sum, { same, cut }) => sum + same.length + cut.length, 0))
  let o = 0
  for (const { same, cut, materialIndex } of runs) {
    if (geometry.groups.length) made.addGroup(o, same.length + cut.length, materialIndex)
    list.set(same, o)
    list.set(cut, o + same.length)
    o += same.length + cut.length
  }
  made.setIndex(new THREE.BufferAttribute(list, 1))
  read.forEach((from, n) => {
    const size = from.itemSize, all = new Float32Array(size * next)
    all.set(was[n])
    all.set(added[n], size * had)
    made.setAttribute(names[n], new THREE.BufferAttribute(all, size))
  })
  return made
}

/** Broken places laid over the skin of the boat where she has struck something. */
export function createWounds() {
  const ray = new THREE.Raycaster(), wounds = [], frame = new THREE.Matrix4(), into = new THREE.Matrix4(), turned = new THREE.Matrix3(), normals = new THREE.Matrix3(), across = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), upward = new THREE.Vector3(), centre = new THREE.Vector3(), ball = new THREE.Sphere()
  const solid = part => part.isMesh && !part.isInstancedMesh && part.geometry.attributes.position?.array && [part.material].flat().every(m => m.visible !== false && !m.transparent && !m.isShaderMaterial)
  const kept = new Map(), way = new THREE.Vector3(), spot = new THREE.Vector3(), place = new THREE.Matrix4(), flat = new THREE.Vector3(), corner_ = new THREE.Vector3(), buckled = (x, y, z) => Math.sin(9.1 * x + 4.3 * y) * Math.sin(7.7 * y - 5.9 * z) + 0.5 * Math.sin(17 * z + 13 * x)
  /** Every point of her skin that lay in the way of the blow is pushed back along it, the foremost furthest, so that what met a flat wall ends flat and folded. */
  function crush(model, met, toward, depth, wide) {
    let front = 0
    const where = p => { way.subVectors(p, met); return { along: way.dot(toward), aside: Math.abs(way.x * toward.z - way.z * toward.x) } }
    model.traverseVisible(part => {
      if (!part.isMesh || part.isInstancedMesh || part.material.transparent || !part.geometry.attributes.position?.array) return
      if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere()
      if (ball.copy(part.geometry.boundingSphere).applyMatrix4(part.matrixWorld).distanceToPoint(met) > wide) return
      const stands = carried(part.geometry.attributes.position, part.matrixWorld)
      for (let i = 0; i < stands.length; i += 6) {
        const x = stands[i] - met.x, y = stands[i + 1] - met.y, z = stands[i + 2] - met.z
        if (Math.abs(y) <= TALLEST && Math.abs(x * toward.z - z * toward.x) < 0.5 * wide) front = Math.min(front, x * toward.x + y * toward.y + z * toward.z)
      }
    })
    const pushed = (p, reach) => {
      const { along: on, aside } = where(p), along = on - front
      if (along > 2 * depth || aside > reach || Math.abs(p.y - met.y) > TALLEST) return false
      const share = 1 - THREE.MathUtils.smoothstep(aside, 0.55 * reach, reach), gone = (2 * depth - along) / 2 * share
      p.addScaledVector(toward, gone * (1 + 0.16 * buckled(p.x, p.y, p.z)))
      p.y += 0.10 * gone * buckled(p.z, p.x, p.y)
      return true
    }
    model.traverseVisible(part => {
      const { geometry } = part
      if (!part.isMesh || !geometry.attributes.position?.array || [part.material].flat().some(m => m.isShaderMaterial)) return
      into.copy(part.matrixWorld).invert()
      if (part.isInstancedMesh) {
        const was = part.instanceMatrix.array.slice()
        let moved = false
        for (let k = 0; k < part.count; k++) {
          part.getMatrixAt(k, place)
          if (!pushed(spot.setFromMatrixPosition(place).applyMatrix4(part.matrixWorld), wide)) continue
          part.setMatrixAt(k, place.setPosition(spot.applyMatrix4(into)))
          moved = true
        }
        if (!moved) return
        if (!kept.has(part)) kept.set(part, () => { part.instanceMatrix.array.set(was); part.instanceMatrix.needsUpdate = true })
        part.instanceMatrix.needsUpdate = true
        return
      }
      if (!geometry.boundingSphere) geometry.computeBoundingSphere()
      if (ball.copy(geometry.boundingSphere).applyMatrix4(part.matrixWorld).distanceToPoint(met) > wide + 2 * depth) return
      if (geometry.morphAttributes.position || part.isSkinnedMesh) return
      const scale = part.matrixWorld.getMaxScaleOnAxis(), heart = met.clone().addScaledVector(toward, front + depth).applyMatrix4(into), reach = 1.5 * (wide + depth) / scale
      const made = finer(geometry, (x, y, z, far) => Math.hypot(x - heart.x, y - heart.y, z - heart.z) < reach + far / 2, Math.max(0.09, 0.11 * wide) / scale)
      const { position, normal } = made.attributes, turn = new THREE.Matrix3().getNormalMatrix(part.matrixWorld), back = new THREE.Matrix3().getNormalMatrix(into), facing = new THREE.Vector3(), one = new THREE.Vector3(), two = new THREE.Vector3(), was = new THREE.Vector3(), now = new THREE.Vector3()
      const stands = carried(position, part.matrixWorld)
      let moved = false
      for (let i = 0; i < position.count; i++) {
        const x = stands[3 * i] - met.x, z = stands[3 * i + 2] - met.z
        if (Math.abs(x * toward.z - z * toward.x) > wide) continue
        was.copy(spot.fromArray(stands, 3 * i))
        if (!pushed(spot, wide)) continue
        moved = true
        now.copy(spot)
        position.setXYZ(i, ...spot.applyMatrix4(into))
        if (!normal) continue
        facing.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize()
        one.set(facing.y, facing.z, facing.x).cross(facing).normalize()
        two.crossVectors(facing, one)
        for (const side of [one, two]) { side.multiplyScalar(0.01).add(was); pushed(side, wide); side.sub(now) }
        normal.setXYZ(i, ...one.cross(two).applyMatrix3(back).normalize())
      }
      if (!moved) return made.dispose()
      if (!kept.has(part)) kept.set(part, () => { part.geometry.dispose(); part.geometry = geometry })
      else part.geometry.dispose()
      part.geometry = made
    })
    return front
  }
  const drop = ({ mesh }) => { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose() }

  function patch(part, size, thick) {
    const { geometry } = part, { position, normal } = geometry.attributes, { index } = geometry, many = (index ?? position).count, blow = [], places = [], facing = [], corner = k => (index ? index.getX(k) : k), p = [0, 1, 2].map(() => new THREE.Vector3()), reach = [1, 1, thick / size]
    into.multiplyMatrices(frame, part.matrixWorld)
    normals.getNormalMatrix(into)
    const back = into.clone().invert(), turn = new THREE.Matrix3().getNormalMatrix(back)
    const stands = carried(position, into)
    const misses = (a, b, c) => {
      for (let k = 0; k < 3; k++) {
        const u = stands[3 * a + k], v = stands[3 * b + k], w = stands[3 * c + k], far = reach[k]
        if (u > far && v > far && w > far || u < -far && v < -far && w < -far) return true
      }
      return false
    }
    for (let i = 0; i < many; i += 3) {
      if (misses(corner(i), corner(i + 1), corner(i + 2))) continue
      for (let k = 0; k < 3; k++) p[k].fromArray(stands, 3 * corner(i + k))
      let polygon = p.map((v, k) => ({ p: v.clone(), n: new THREE.Vector3().fromBufferAttribute(normal, corner(i + k)).applyMatrix3(normals).normalize() }))
      if (polygon[0].n.z + polygon[1].n.z + polygon[2].n.z < 0.3) continue
      if (across.subVectors(p[1], p[0]).cross(corner_.subVectors(p[2], p[0])).dot(polygon[0].n) < 0) polygon.reverse()
      for (let a = 0; a < 3 && polygon.length; a++) for (const side of [-1, 1]) polygon = trimmed(polygon, a, side, reach[a])
      for (let k = 1; k < polygon.length - 1; k++) for (const v of [polygon[0], polygon[k], polygon[k + 1]]) {
        blow.push(v.p.x, v.p.y, v.p.z)
        facing.push(...across.copy(v.n).applyMatrix3(turn).normalize())
        places.push(...across.copy(v.p).applyMatrix4(back))
      }
    }
    if (!places.length) return null
    const made = new THREE.BufferGeometry()
    for (const [name, list] of [['position', places], ['normal', facing], ['blow', blow]]) made.setAttribute(name, new THREE.Float32BufferAttribute(list, 3))
    return made
  }

  return {
    clear() {
      wounds.splice(0).forEach(drop)
      for (const mend of kept.values()) mend()
      kept.clear()
      undent()
    },
    get many() { return wounds.length },
    /** `from` lies outside her and `toward` points at her, both in the scene */
    open(model, from, toward, { severity, size, raked, of, most }) {
      if (severity < SHOWS_FROM) return null
      const parts = []
      model.updateWorldMatrix(true, true)
      model.traverseVisible(part => { if (solid(part)) parts.push(part) })
      ray.set(from, toward)
      const [met] = ray.intersectObjects(parts, false)
      if (!met) return null
      const depth = severity < CRUMPLES_FROM ? 0 : Math.min(OF[of].folds * most * Math.min(severity, 1.6) ** 0.7, DEEPEST)
      if (depth > 0.01) {
        const wide = 0.6 * size + 2.2 * depth, front = crush(model, met.point, toward, depth, wide)
        flat.copy(met.point).addScaledVector(toward, front).applyMatrix4(into.copy(model.matrixWorld).invert())
        way.copy(toward).transformDirection(into).multiplyScalar(depth)
        dent(flat.x, flat.z, way.x, way.z, wide)
        met.point.addScaledVector(toward, Math.max(depth + front / 2, 0))
      }
      upward.copy(up).addScaledVector(toward, -toward.y).normalize()
      across.crossVectors(upward, centre.copy(toward).negate())
      frame.makeBasis(across, upward, centre).scale(new THREE.Vector3(size * (1 + 0.6 * raked), size, size)).setPosition(met.point).invert()
      for (const part of parts) {
        part.geometry.boundingSphere ?? part.geometry.computeBoundingSphere()
        if (ball.copy(part.geometry.boundingSphere).applyMatrix4(part.matrixWorld).distanceToPoint(met.point) > 1.5 * size * (1 + 0.6 * raked)) continue
        const made = patch(part, size, 0.9 * size)
        if (!made) continue
        const mesh = new THREE.Mesh(made, woundOf(OF[of], severity, raked, 40 * Math.random()))
        mesh.receiveShadow = true
        part.add(mesh)
        wounds.push({ mesh })
        while (wounds.length > MOST) drop(wounds.shift())
      }
      return { depth }
    },
  }
}
