import * as THREE from 'three'
import { chance } from './chance.js'
import { NOISE_GLSL } from './swamp-sky.js'
import { flowerBoxes } from './tuebingen-stonework.js'
import { fromLand, heightAt, standing } from './tuebingen-land.js'
import { HEDGES, builtUpon } from './tuebingen-riverside.js'
import { walledUp } from './tuebingen-stonework.js'

/** the weeping willows that hang over the water by the tower, as [x, z, height, radius] */
const WILLOWS = [[1096, 390.5, 11, 6.2], [1127.5, 381.5, 10, 6], [1143, 375.5, 8, 4.6]], CLEARED = 7
/** how many shots a trunk bears for every metre of its radius, and how far over a fallen tree lies */
const HOLDS = 7, LIES = 1.47, FURTHEST = 1.44, TRODDEN = 2.2, AROUND = Array.from({ length: 8 }, (_, k) => [Math.cos(Math.PI * k / 4), Math.sin(Math.PI * k / 4)])
const { cos, sin, PI, hypot, max } = Math, KINDS = 4, SMALL = matchMedia('(pointer: coarse)').matches ? 0.55 : 1
/** how far off each likeness of a tree serves, how many sprays of leaves it has and how big those are */
const LIKENESSES = [[65 * SMALL, 1500, 0.13], [190 * SMALL, 430, 0.22], [Infinity, 110, 0.44]], SHRUBS = [[55 * SMALL, 420, 0.15], [170 * SMALL, 130, 0.27], [Infinity, 40, 0.48]], SHADOWS_TO = 165, TURNS = Math.cos(0.10)
/** sprays of leaves on a clear ground, four to a sheet */
function leaves() {
  const SIDE = 512, pen = new OffscreenCanvas(SIDE, SIDE).getContext('2d'), random = chance(5)
  for (let q = 0; q < 4; q++) for (let k = 0; k < 130; k++) {
    const a = 6.283 * random(), r = 104 * random() ** 0.6, x = (q % 2) * 256 + 128 + r * cos(a), y = (q >> 1) * 256 + 128 + r * sin(a), size = 9 + 9 * random(), lit = 60 + 46 * random()
    pen.save()
    pen.translate(x, y)
    pen.rotate(6.283 * random())
    pen.fillStyle = `hsl(${72 + 24 * random()} ${28 + 16 * random()}% ${lit / 2.9}%)`
    pen.beginPath()
    for (let p = 0; p < 10; p++) { const t = 0.628 * p, far = size * (p % 2 ? 0.52 : 1); pen.lineTo(far * cos(t), far * 0.85 * sin(t)) }
    pen.fill()
    pen.restore()
  }
  return Object.assign(new THREE.CanvasTexture(pen.canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 })
}

/** one tree a metre high and a metre in radius: a trunk, limbs, and cards of leaves gathered in clumps, whose light comes as if off the whole crown */
function grow(seed, cards, size) {
  const random = chance(seed), wood = { position: [], normal: [], uv: [], index: [] }, leaf = { position: [], normal: [], uv: [], index: [] }
  const limb = (from, to, r0, r1, sides = 7) => {
    const way = to.clone().sub(from).normalize(), u = new THREE.Vector3(way.z, 0, -way.x + 1e-4).normalize(), v = way.clone().cross(u), first = wood.position.length / 3
    for (const [p, r, h] of [[from, r0, 0], [to, r1, 1]]) for (let k = 0; k <= sides; k++) {
      const a = 2 * PI * k / sides, n = u.clone().multiplyScalar(cos(a)).addScaledVector(v, sin(a))
      wood.position.push(p.x + n.x * r, p.y + n.y * r * 0.3, p.z + n.z * r)
      wood.normal.push(n.x, n.y, n.z)
      wood.uv.push(k / sides, h)
    }
    for (let k = 0; k < sides; k++) { const o = first + k, p = o + sides + 1; wood.index.push(o, o + 1, p, p, o + 1, p + 1) }
  }
  const root = new THREE.Vector3(0, -0.05, 0), fork = new THREE.Vector3(0.03 * (random() - 0.5), 0.24, 0.03 * (random() - 0.5)), clumps = []
  limb(root, fork, 0.085, 0.060, 11)
  for (let k = 0; k < 15; k++) {
    const a = 2.4 * k + random(), up = 0.30 + 0.60 * k / 14, out = 0.78 * Math.sqrt(Math.max(1 - ((up - 0.52) / 0.48) ** 2, 0.04)) * (0.68 + 0.42 * random()), tip = new THREE.Vector3(out * cos(a), up, out * sin(a))
    const elbow = fork.clone().lerp(new THREE.Vector3(0, up, 0), 0.35).lerp(tip, 0.45)
    elbow.y += 0.03
    limb(fork, elbow, 0.036, 0.022, 6)
    limb(elbow, tip, 0.022, 0.006, 5)
    clumps.push([tip, 0.34 + 0.12 * random()])
  }
  clumps.push([new THREE.Vector3(0, 0.66, 0), 0.5])
  for (let k = 0; k < cards; k++) {
    const [middle, wide] = clumps[k % clumps.length], a = 2 * PI * random(), c = 2 * random() - 1, s = Math.sqrt(1 - c * c), far = wide * (0.55 + 0.45 * random())
    const at = new THREE.Vector3(middle.x + far * s * cos(a), middle.y + 0.42 * far * c, middle.z + far * s * sin(a))
    const out = new THREE.Vector3(at.x, 1.9 * (at.y - 0.56), at.z).normalize().lerp(new THREE.Vector3(s * cos(a), c, s * sin(a)), 0.45).normalize()
    const u = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(), v = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(u).normalize(), half = size * (0.7 + 0.6 * random()), q = Math.floor(4 * random()), first = leaf.position.length / 3
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      leaf.position.push(at.x + half * (i * u.x + j * v.x), at.y + 0.42 * half * (i * u.y + j * v.y), at.z + half * (i * u.z + j * v.z))
      leaf.normal.push(out.x, out.y, out.z)
      leaf.uv.push((q % 2 + (i + 1) / 2) / 2, (Math.floor(q / 2) + (j + 1) / 2) / 2)
    }
    leaf.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  return [wood, leaf].map(({ position, normal, uv, index }) => {
    const made = new THREE.BufferGeometry().setIndex(index)
    made.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    made.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
    made.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    return made
  })
}

/** strands that stream out from a dozen boughs and hang, here thick, there open, nearly down to the water */
function willow(seed) {
  const random = chance(seed), position = [], normal = [], uv = [], color = [], index = []
  const boughs = Array.from({ length: 13 }, (_, k) => { const a = 2.4 * k + random(), out = k < 3 ? 0.2 * random() : 0.35 + 0.35 * random(); return { x: out * cos(a), z: out * sin(a), top: k < 3 ? 0.9 + 0.1 * random() : 0.95 - 0.55 * out - 0.16 * random(), reach: 0.24 + 0.16 * random() } })
  for (let k = 0; k < 1900; k++) {
    const bough = boughs[k % boughs.length], a = 6.283 * random(), far = bough.reach * Math.sqrt(random()), swell = far / bough.reach, top = bough.top - 0.15 * swell * swell + 0.10 * (random() - 0.6), long = (0.22 + 0.6 * random() ** 1.3) * (0.55 + 0.6 * swell), low = Math.max(top - long, 0.015 + 0.12 * random()), wide = 0.045 + 0.045 * random(), turn = a + 1.57 + 1.6 * (random() - 0.5), lit = 0.42 + 0.58 * Math.min(hypot(bough.x + far * cos(a), bough.z + far * sin(a)) / 0.8, 1) * (0.7 + 0.3 * random())
    const steps = 5, first = position.length / 3, sway = 0.05 * (random() - 0.5)
    for (let j = 0; j <= steps; j++) for (const i of [-1, 1]) {
      const t = j / steps, r = far * (0.62 + 0.45 * Math.sqrt(t)), x = bough.x + r * cos(a), z = bough.z + r * sin(a)
      position.push(x + i * wide * cos(turn) + sway * t * t, top + (low - top) * t + 0.05 * Math.sin(3.1 * Math.min(2.5 * t, 1)), z + i * wide * sin(turn))
      const out = hypot(x, z) || 1
      normal.push(0.55 * cos(a) + 0.5 * x / out, 0.62 - 0.45 * t, 0.55 * sin(a) + 0.5 * z / out)
      uv.push((i + 1) / 2, 1 - t)
      color.push(...Array(3).fill(lit * (1 - 0.25 * t)))
    }
    for (let j = 0; j < steps; j++) { const o = first + 2 * j; index.push(o, o + 1, o + 2, o + 2, o + 1, o + 3) }
  }
  const made = new THREE.BufferGeometry().setIndex(index)
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]]) made.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  return made
}
function petals() {
  const SIDE = 512, HALF = SIDE / 2, pen = new OffscreenCanvas(SIDE, SIDE).getContext('2d'), random = chance(17)
  for (const [q, hue, full] of [[0, null, 0], [1, 352, 80], [2, 356, 74], [3, 46, 88]]) for (let k = 0; k < 190; k++) {
    const a = 6.283 * random(), r = 100 * Math.sqrt(random()), petal = hue !== null && k > 60, size = petal ? 11 : 13
    pen.fillStyle = petal ? `hsl(${hue + 8 * (random() - 0.5)} ${full}% ${30 + 18 * random()}%)` : `hsl(${92 + 20 * random()} 40% ${13 + 13 * random()}%)`
    pen.beginPath()
    pen.ellipse((q % 2) * HALF + 128 + r * cos(a), (q >> 1) * HALF + 128 + r * sin(a), size, size * 0.7, 6.28 * random(), 0, 6.3)
    pen.fill()
  }
  return new THREE.MeshStandardMaterial({ map: Object.assign(new THREE.CanvasTexture(pen.canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.7 })
}
function strands() {
  const pen = new OffscreenCanvas(256, 1024).getContext('2d'), random = chance(8)
  for (let k = 0; k < 9; k++) {
    const x = 18 + 220 * (k + random()) / 9, starts = 190 * random(), ends = 420 + 600 * random(), bends = 10 * (random() - 0.5), at = y => x + bends * Math.sin(y / 170)
    pen.strokeStyle = '#6f6c38'
    pen.lineWidth = 1.6
    pen.beginPath(); pen.moveTo(at(starts), starts); for (let y = starts; y < ends; y += 30) pen.lineTo(at(y), y); pen.stroke()
    const tone = random()
    for (let y = starts; y < ends; y += 15) for (const side of [-1, 1]) {
      pen.fillStyle = `hsl(${68 + 18 * random()} ${30 + 12 * random()}% ${20 + 8 * tone + 15 * random()}%)`
      pen.beginPath(); pen.ellipse(at(y) + side * 6, y + 14 * random(), 2.9, 15 + 4 * random(), -side * (0.25 + 0.3 * random()), 0, 6.3); pen.fill()
    }
  }
  return Object.assign(new THREE.CanvasTexture(pen.canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
}

const BANKS = (() => {
  const random = chance(99), made = []
  for (let k = 0; k < 400000 && made.length < 2600; k++) {
    const x = 380 + 1560 * random(), z = 330 + 390 * random(), far = -fromLand(x, z)
    if (far > 0.3 && far < 2.6 && Math.sin(0.11 * x + 2) + Math.sin(0.047 * x + 0.09 * z) + 1.4 * random() > 0.7) made.push([x, z])
  }
  return made
})()
export function createTrees(land) {
  const bark = new THREE.MeshStandardMaterial({ roughness: 0.95 }), foliage = new THREE.MeshStandardMaterial({ map: leaves(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.8 })
  /** planes shed their bark in plates: pale cream, olive and grey beside each other */
  bark.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position * vec3(9.0, 22.0, 9.0);\n#ifdef USE_INSTANCING\nvAt += 40.0 * fract(instanceMatrix[3].xyz * 0.37);\n#endif')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${NOISE_GLSL}`).replace('#include <color_fragment>', `
      float plates = smooth_(vAt.xy * 3.0 + vAt.z * 2.3), finer = smooth_(vAt.zy * 9.0 + vAt.x * 7.0), high = smoothstep(4.0, 7.0, vAt.y);
      vec3 c = mix(vec3(0.17, 0.155, 0.115), vec3(0.25, 0.25, 0.17), smoothstep(0.40, 0.46, plates));
      c = mix(c, vec3(0.44, 0.41, 0.32), smoothstep(0.58, 0.63, plates + 0.12 * high));
      diffuseColor.rgb = c * (0.55 + 0.6 * finer);`)
  }
  foliage.onBeforeCompile = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal), nonPerturbedNormal = normal;') }
  const random = chance(31), dummy = new THREE.Object3D(), tint = new THREE.Color()
  const own = standing.filter(({ x, z }) => !walledUp(x, z) && !builtUpon(x, z) && WILLOWS.every(([u, v]) => hypot(x - u, z - v) > CLEARED)).map((tree, k) => {
    dummy.position.set(tree.x, tree.y, tree.z)
    dummy.rotation.y = 6.283 * random()
    const wide = Math.min(Math.max(1.2 * tree.wide + 0.4, 0.31 * tree.tall), 0.56 * tree.tall)
    dummy.scale.set(wide, tree.tall, wide)
    dummy.updateMatrix()
    return { ...tree, crown: 0.8 * wide, stout: Math.min(Math.max(0.035 * wide + 0.008 * tree.tall, 0.12), 0.5), kind: k % KINDS, matrix: dummy.matrix.clone(), tint: tint.setHSL(0.20 + 0.07 * random(), 0.16, 0.80 + 0.18 * random()).clone() }
  })
  const sets = Array.from({ length: KINDS }, (_, kind) => LIKENESSES.map(([to, cards, size], rough) => {
    const mine = own.filter(tree => tree.kind === kind), meshes = grow(40 + kind, cards, size).map((geometry, leafy) => Object.assign(new THREE.InstancedMesh(geometry, leafy ? foliage : bark, mine.length), { castShadow: rough < 2, receiveShadow: true, frustumCulled: false }))
    meshes[1].instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3 * mine.length), 3)
    land.add(...meshes)
    return { mine, meshes, from: rough ? LIKENESSES[rough - 1][0] : 0, to }
  })).flat()
  const hanging = new THREE.MeshStandardMaterial({ map: strands(), vertexColors: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.7 })
  hanging.onBeforeCompile = foliage.onBeforeCompile
  const willows = WILLOWS.map(([x, z, tall, wide], k) => {
    const mesh = new THREE.Mesh(willow(60 + k), hanging), trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 0.75 * tall, 10).translate(0, 0.36 * tall, 0), bark)
    const crown = new THREE.Mesh(grow(90 + k, 1100, 0.10)[1], foliage)
    crown.position.set(x, 0.30 * tall, z)
    crown.scale.set(0.86 * wide, 0.78 * tall, 0.86 * wide)
    mesh.position.set(x, 0.25, z)
    mesh.scale.set(wide, tall, wide)
    trunk.position.set(x, heightAt(x, z), z)
    for (const one of [mesh, trunk, crown]) Object.assign(one, { castShadow: true, receiveShadow: true })
    land.add(mesh, trunk, crown)
    const meshes = [mesh, trunk, crown].map(one => { one.updateMatrix(); one.matrixAutoUpdate = false; return [one, one.matrix.clone()] }), matrix = new THREE.Matrix4()
    return { x, y: heightAt(x, z), z, tall, crown: 0.8 * wide, matrix, follow() { for (const [one, stood] of meshes) one.matrix.multiplyMatrices(matrix, stood) } }
  })
  /** what grows wild between the water and the land */
  const places = []
  for (const [x, z] of BANKS) if (places.length < 2600 && !builtUpon(x, z)) {
    dummy.position.set(x, heightAt(x, z) - 0.25, z)
    dummy.rotation.y = 6.283 * random()
    const size = 0.8 + 1.5 * random() ** 1.6
    dummy.scale.set(size * 1.25, size * (1.1 + 0.7 * random()), size * 1.25)
    dummy.updateMatrix()
    places.push(dummy.matrix.clone())
  }
  for (const [x, z, tall] of HEDGES) {
    dummy.position.set(x, heightAt(x, z) - 0.2, z)
    dummy.rotation.y = 6.283 * random()
    dummy.scale.set(0.8, tall * (0.94 + 0.12 * random()), 0.8)
    dummy.updateMatrix()
    places.push(dummy.matrix.clone())
  }
  const shrubs = places.map(matrix => ({ x: matrix.elements[12], y: matrix.elements[13], z: matrix.elements[14], tall: 1.5, matrix, tint: tint.setHSL(0.20 + 0.09 * random(), 0.22, 0.72 + 0.25 * random()).clone() }))
  SHRUBS.forEach(([to, cards, size], rough) => {
    const mesh = Object.assign(new THREE.InstancedMesh(grow(77, cards, size)[1], foliage, shrubs.length), { castShadow: rough === 0, receiveShadow: true, frustumCulled: false, instanceColor: new THREE.InstancedBufferAttribute(new Float32Array(3 * shrubs.length), 3) })
    land.add(mesh)
    sets.push({ mine: shrubs, meshes: [mesh], from: rough ? SHRUBS[rough - 1][0] : 0, to })
  })
  const pots = flowerBoxes(), blooms = new THREE.InstancedMesh(grow(81, 150, 0.17)[1], petals(), pots.length)
  pots.forEach(([x, y, z], k) => {
    dummy.position.set(x, y - 0.35, z)
    dummy.rotation.y = 6.283 * random()
    dummy.scale.set(0.42, 0.85 + 0.3 * random(), 0.42)
    dummy.updateMatrix()
    blooms.setMatrixAt(k, dummy.matrix)
  })
  Object.assign(blooms, { castShadow: true, receiveShadow: true })
  land.add(blooms)
  /** whether a tree leaning so far is clear of the plates: its trunk, and a round crown at two thirds of its height */
  function clears({ x, y, z, tall, leant }, outX, outZ, wide, overhead) {
    const s = sin(leant), c = cos(leant), under = (along, aside, high) => y + high < overhead(x + outX * along - outZ * aside, z + outZ * along + outX * aside)
    for (const share of [0.15, 0.35, 0.55]) if (!under(share * tall * s, 0, share * tall * c)) return false
    for (const [u, v] of AROUND) for (const [far, high] of [[1, 0], [0.7, 0.24]]) if (!under(0.66 * tall * s + far * wide * u, far * wide * v, max(0.66 * tall * c + high * tall * c, 0.4))) return false
    return under(0.66 * tall * s, 0, 0.66 * tall * c + 0.3 * tall * max(c, 0.3))
  }
  const last = new THREE.Vector2(Infinity, Infinity), looked = new THREE.Vector2(), ahead = new THREE.Vector3()
  const laid = new THREE.Quaternion(), falls = new THREE.Vector3(), about = new THREE.Vector3(), spun = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0), toppling = []
  return {
    standing: own,
    /** a shot has gone into the trunk; enough of them, and the tree goes over the way they flew */
    struck(tree, { x, z }) {
      tree.borne = (tree.borne ?? 0) + 1
      if (tree.borne < HOLDS * tree.stout) return
      const off = Math.atan2(z, x) + 0.5 * (Math.random() - 0.5)
      tree.down = true
      toppling.push({ tree, stood: tree.matrix.clone(), axis: new THREE.Vector3(Math.sin(off), 0, -cos(off)), leans: 0.02, swings: 0.12 })
    },
    topple(dt) {
      for (const one of toppling) {
        const { tree: { x, y, z, tall, matrix }, stood, axis } = one
        one.swings += (1.5 * 9.81 / tall * Math.sin(one.leans) - 0.05 * one.swings * Math.abs(one.swings) * tall) * dt
        one.leans = Math.min(one.leans + one.swings * dt, LIES)
        matrix.makeTranslation(x, y, z).multiply(spun.makeRotationFromQuaternion(laid.setFromAxisAngle(axis, one.leans))).multiply(spun.makeTranslation(-x, -y, -z)).multiply(stood)
      }
      if (!toppling.length) return
      last.set(Infinity, Infinity)
      toppling.splice(0, Infinity, ...toppling.filter(({ leans }) => leans < LIES))
    },
    /** Every tree that something heavy has come down beside leans out from it as far as it must to clear the plates, `pressedAt` telling how high they are over each spot; what has no way out is crushed, and the flowers come off a fallen bridge. */
    fell(pressedAt) {
      let moved = false
      for (const tree of [...own, ...shrubs, ...willows]) {
        if (tree.crushed) continue
        const wide = tree.crown ?? 1, overhead = (x, z) => pressedAt(x, z) || Infinity
        if (AROUND.every(([u, v]) => overhead(tree.x + u * wide, tree.z + v * wide) > tree.y + tree.tall + 1)) continue
        if (!tree.stood) {
          tree.stood = tree.matrix.clone()
          tree.leant = 0
        }
        if (overhead(tree.x, tree.z) < tree.y + TRODDEN) tree.crushed = true
        else {
          let x = 0, z = 0
          for (const [u, v] of AROUND) { const open = overhead(tree.x + 1.6 * u * wide, tree.z + 1.6 * v * wide) > tree.y + 0.5 * tree.tall ? 1 : -1; x += u * open; z += v * open }
          const long = hypot(x, z)
          if (long > 0.3 && !tree.outward) tree.outward = [x / long, z / long]
          const [outX, outZ] = tree.outward ?? [1, 0]
          while (tree.leant <= FURTHEST && !clears(tree, outX, outZ, wide, overhead)) tree.leant += 0.04
          tree.crushed = tree.leant > FURTHEST
          laid.setFromAxisAngle(about.set(outZ, 0, -outX), tree.leant)
          tree.matrix.makeTranslation(tree.x, tree.y, tree.z).multiply(spun.makeRotationFromQuaternion(laid)).multiply(spun.makeTranslation(-tree.x, -tree.y, -tree.z)).multiply(tree.stood)
        }
        if (tree.crushed) tree.matrix.copy(none)
        tree.down = tree.crushed || tree.leant > 0.5
        tree.follow?.()
        moved = true
      }
      if (moved) last.set(Infinity, Infinity)
      let bare = false
      pots.forEach((pot, k) => { const left = pot && pressedAt(pot[0], pot[2]); if (left && left < pot[1]) { blooms.setMatrixAt(k, none); pots[k] = null; bare = true } })
      if (bare) blooms.instanceMatrix.needsUpdate = true
    },
    /** chooses what to draw of every tree for an eye at (x, z): nothing of those behind it, but for the ones whose shadows may be seen */
    settle(x, z, camera) {
      camera.getWorldDirection(ahead)
      const level = hypot(ahead.x, ahead.z) || 1, dx = ahead.x / level, dz = ahead.z / level
      if (hypot(x - last.x, z - last.y) < 4 && dx * looked.x + dz * looked.y > TURNS) return
      last.set(x, z)
      looked.set(dx, dz)
      const steep = level < 0.75, half = Math.atan(Math.tan(camera.fov * PI / 360) * camera.aspect) + 0.16, edge = half < 1.5 ? cos(half) : -1
      for (const { mine, meshes, from, to } of sets) {
        const leaves = meshes[meshes.length - 1]
        let k = 0
        for (const tree of mine) {
          const ex = tree.x - x, ez = tree.z - z, far = hypot(ex, ez)
          if (far < from || far >= to || !steep && far > SHADOWS_TO && ex * dx + ez * dz < far * edge - 12) continue
          for (const mesh of meshes) mesh.setMatrixAt(k, tree.matrix)
          leaves.setColorAt(k++, tree.tint)
        }
        for (const mesh of meshes) { mesh.count = k; mesh.visible = k > 0; mesh.instanceMatrix.needsUpdate = true }
        leaves.instanceColor.needsUpdate = true
      }
    },
  }
}
