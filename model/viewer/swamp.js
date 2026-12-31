import * as THREE from 'three'
import { TILE, TRUNK, ferns, groundAt, groundMap, indexed, kneesNear, lilies, logsNear, nearest, reeds, trees, trunksNear } from './swamp-land.js'
import { bark, broadSprays, cypressSprays, fernFronds, litter, mossHanks, ripples } from './swamp-leaves.js'
import { growFern, growKnee, growLilies, growLog, growReeds, growTree } from './swamp-plants.js'
import { SUNWARD, createSwampSky, surroundings } from './swamp-sky.js'
import { NEAR_TREES, makeWayFor, passing, pictureTrees, skins, wind } from './swamp-skin.js'
import { createAnimals } from './swamp-animals.js'
import { UNREFLECTED, createWater } from './swamp-water.js'
import { createMotes } from './swamp-motes.js'

const UP = new THREE.Vector3(0, 1, 0), MOVED = 2, PLAIN_PADS = 16, FAR_TREES = 330, SHADED = 46, SHADOW = 4096
const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3()

/** everything of one sort that stands within reach, drawn from a few shapes */
function stand(land, shapes, near, reach, most, { shadow = true, sinks = 0, mirrored = true, fades = true, from = 0 } = {}) {
  const sorts = shapes.map(parts => parts.map(([geometry, material, depth]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, most)
    Object.assign(mesh, { castShadow: shadow, receiveShadow: true, frustumCulled: false, count: 0 })
    if (depth) mesh.customDepthMaterial = depth
    if (!mirrored) mesh.layers.set(UNREFLECTED)
    land.add(mesh)
    return mesh
  }))
  const tally = shapes.map(() => 0)
  return (x, z, baseX, baseZ, beyond) => {
    tally.fill(0)
    near(x, z, reach + beyond, (item, dx, dz, far) => {
      const sort = sorts[item.kind]
      if (!sort || far < from || tally[item.kind] >= most) return
      const grown = item.size * (fades ? 1 - THREE.MathUtils.smoothstep(far, reach * 0.82, reach) : 1)
      place.compose(at.set(x + dx - baseX, item.y - sinks, z + dz - baseZ), turn.setFromAxisAngle(UP, item.turn), size.setScalar(Math.max(grown, 1e-3)))
      for (const mesh of sort) mesh.setMatrixAt(tally[item.kind], place)
      tally[item.kind]++
    })
    sorts.forEach((sort, k) => { for (const mesh of sort) { mesh.count = tally[k]; mesh.instanceMatrix.needsUpdate = true } })
  }
}

function farTrees(land, material, most = 9000) {
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), material, most), tree = new THREE.InstancedBufferAttribute(new Float32Array(4 * most), 4), one = new THREE.Matrix4()
  mesh.geometry.setAttribute('tree', tree)
  Object.assign(mesh, { frustumCulled: false, count: 0 })
  land.add(mesh)
  const copies = [-1, 0, 1]
  return (x, z, baseX, baseZ) => {
    let n = 0
    for (const item of trees) for (const i of copies) for (const j of copies) {
      const dx = nearest(item.x - x) + i * TILE, dz = nearest(item.z - z) + j * TILE, far = Math.hypot(dx, dz)
      if (far > FAR_TREES || far < NEAR_TREES[0] - 14 || n >= most) continue
      mesh.setMatrixAt(n, one.makeTranslation(x + dx - baseX, 0, z + dz - baseZ))
      tree.setXYZW(n++, item.turn, item.kind, item.size, (item.x * 7.3 + item.z * 3.1) % 1)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = tree.needsUpdate = true
  }
}

function banks(land, material) {
  const cells = TILE, index = [], deep = [], position = new Float32Array(3 * (cells + 1) ** 2), uv = new Float32Array(2 * (cells + 1) ** 2), normal = new Float32Array(3 * (cells + 1) ** 2)
  for (let j = 0, o = 0; j <= cells; j++) for (let i = 0; i <= cells; i++, o++) {
    position.set([i, groundAt(i, j), j], 3 * o)
    normal.set(at.set(groundAt(i - 0.5, j) - groundAt(i + 0.5, j), 1, groundAt(i, j - 0.5) - groundAt(i, j + 0.5)).normalize().toArray(), 3 * o)
    uv.set([i / 2.2, j / 2.2], 2 * o)
    if (i < cells && j < cells) {
      const corners = [o, o + 1, o + cells + 1, o + cells + 2]
      const shoal = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([a, b]) => groundAt(i + a, j + b))) > -0.12
      ;(shoal ? index : deep).push(corners[0], corners[2], corners[1], corners[1], corners[2], corners[3])
    }
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, array, wide] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, wide))
  const shoals = index.length
  geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(index.concat(deep)), 1))
  geometry.setDrawRange(0, shoals)
  const mesh = new THREE.InstancedMesh(geometry, material, 9)
  Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
  land.add(mesh)
  const settle = (x, z, baseX, baseZ) => {
    const i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE)
    let n = 0
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) mesh.setMatrixAt(n++, place.makeTranslation((i0 + i) * TILE - baseX, 0, (j0 + j) * TILE - baseZ))
    mesh.instanceMatrix.needsUpdate = true
  }
  return { settle, bare(on) { geometry.setDrawRange(0, on ? Infinity : shoals) } }
}

export function createSwamp({ renderer, scene }) {
  const land = new THREE.Group(), sky = createSwampSky(), ground = groundMap(), [barkColour, slopes] = bark(), maps = { sprays: cypressSprays(), leaves: broadSprays(), moss: mossHanks(), fern: fernFronds(), bark: barkColour, slopes, ground: litter() }
  const looks = skins(maps), kinds = TRUNK.map((_, k) => growTree(k)), casts = (map, alphaTest) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest, side: THREE.DoubleSide }), cast = { cypress: casts(maps.sprays, 0.4), broad: casts(maps.leaves, 0.4), moss: casts(maps.moss, 0.35) }
  const near = kinds.map(tree => [[tree.wood, looks.wood], ...tree.leaves ? [[tree.leaves, tree.broad ? looks.broad : looks.cypress, tree.broad ? cast.broad : cast.cypress]] : [], [tree.moss, looks.moss, cast.moss]])
  const water = createWater({ renderer, scene, ground, litter: maps.ground, ripple: ripples(), sunward: SUNWARD })
  const woods = [stand(land, near, trunksNear, NEAR_TREES[1] + 3, 140, { fades: false }), farTrees(land, pictureTrees(renderer, kinds, maps))]
  const bed = banks(land, looks.ground), motes = createMotes()
  const stands = [
    stand(land, [0, 1, 2].map(k => [[growKnee(k), looks.timber]]), kneesNear, 44, 500),
    stand(land, [[[growLog(), looks.timber]]], logsNear, 90, 40),
    stand(land, [0, 1].map(k => [[growReeds(k), looks.reeds]]), indexed(reeds), 52, 2600, { shadow: false }),
    stand(land, [[[growFern(), looks.fern]]], indexed(ferns), 42, 700, { shadow: false }),
    stand(land, [0, 1].map(k => [[growLilies(k), looks.lilies]]), indexed(lilies), PLAIN_PADS, 600, { shadow: false, mirrored: false, fades: false }),
    stand(land, [0, 1].map(k => [[growLilies(k, true), looks.lilies]]), indexed(lilies), 60, 2200, { shadow: false, mirrored: false, from: PLAIN_PADS }),
    bed.settle,
  ]
  const sun = new THREE.DirectionalLight(0xffdca8, 7.0), side = new THREE.Vector3().crossVectors(UP, SUNWARD).normalize(), over = new THREE.Vector3().crossVectors(SUNWARD, side)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(SHADOW)
  Object.assign(sun.shadow.camera, { left: -SHADED, right: SHADED, top: SHADED, bottom: -SHADED, near: 1, far: 190 })
  Object.assign(sun.shadow, { bias: -0.00018, normalBias: 0.03, radius: 2.5 })
  scene.environment = surroundings(renderer, sky)
  scene.environmentIntensity = 0.78
  sky.uniforms.uDisc.value = 1
  scene.add(sky.dome, land, water.mesh, motes.mesh, sun, sun.target)
  sun.layers.enable(UNREFLECTED)
  const animals = createAnimals(land, water.ripples), last = new THREE.Vector4(Infinity, Infinity, Infinity, Infinity), now = new THREE.Vector4(), base = new THREE.Vector2()

  /** the sun's shadows are laid out on the land rather than about the boat, so that they do not shimmer as she moves */
  function aimSun(here, ahead) {
    const texel = 2 * SHADED / SHADOW
    at.set(here.x + ahead.x, 5, here.y + ahead.y)
    const a = at.dot(side), b = at.dot(over)
    at.addScaledVector(side, Math.round(a / texel) * texel - a).addScaledVector(over, Math.round(b / texel) * texel - b)
    sun.target.position.set(at.x - here.x, at.y, at.z - here.y)
    sun.position.copy(SUNWARD).multiplyScalar(95).add(sun.target.position)
  }

  return {
    fit(hull, shape) {
      water.fit(hull, shape)
      makeWayFor(shape)
    },
    sun, water, land, animals, sky, groundAt, trunksNear,
    /** `here` is where the boat is on the land; she herself stays at the middle of the scene, and is seen from `eye` */
    update(dt, here, ahead, boat, toBoat, eye) {
      wind.uTime.value += dt
      sky.uniforms.uTime.value += dt
      wind.uGust.value = 0.8 + 0.5 * Math.sin(wind.uTime.value * 0.31) * Math.sin(wind.uTime.value * 0.17 + 1)
      now.set(here.x, here.y, eye.x, eye.z)
      if (Math.hypot(here.x - last.x, here.y - last.y) > MOVED || Math.hypot(here.x + eye.x - last.x - last.z, here.y + eye.z - last.y - last.w) > MOVED) {
        last.copy(now)
        base.set(Math.round(here.x / TILE) * TILE, Math.round(here.y / TILE) * TILE)
        for (const settle of woods) settle(here.x + eye.x, here.y + eye.z, base.x, base.y, 0.5 * Math.hypot(eye.x, eye.z))
        for (const settle of stands) settle(here.x + 0.5 * eye.x, here.y + 0.5 * eye.z, base.x, base.y, 0)
      }
      land.position.set(base.x - here.x, 0, base.y - here.y)
      passing.uHeaded.value.set(Math.cos(boat.heading), Math.sin(boat.heading), boat.pace)
      const under = eye.y < 0
      bed.bare(eye.y < 0.3)
      motes.update(dt, under, here, eye)
      aimSun(here, ahead)
      animals.update(dt, here, base, boat.blown)
      water.update(dt, here, boat, toBoat)
    },
  }
}
