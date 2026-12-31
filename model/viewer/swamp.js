import * as THREE from 'three'
import { TILE, TRUNK, carcasses, ferns, groundAt, groundMap, indexed, kneesNear, level, lilies, logsNear, nearest, reeds, trees, trunksNear } from './swamp-land.js'
import { bark, broadSprays, cypressSprays, fernFronds, litter, mossHanks, ripples } from './swamp-leaves.js'
import { growFern, growKnee, growLilies, growLog, growReeds, growTree } from './swamp-plants.js'
import { SUNWARD, createSwampSky, surroundings } from './swamp-sky.js'
import { NEAR_TREES, makeWayFor, passing, pictureTrees, skins, wind } from './swamp-skin.js'
import { createAnimals } from './swamp-animals.js'
import { createClearing, createOutlook, stand } from './swamp-stands.js'
import { UNREFLECTED, createWater } from './swamp-water.js'
import { createMotes } from './swamp-motes.js'
import { createDriftwood, flowAt } from './swamp-flow.js'
import { createHouse } from './swamp-house.js'
import { carcassHide, createRot, growCarcass } from './swamp-rot.js'

const UP = new THREE.Vector3(0, 1, 0), MOVED = 2, MOVED_FAR = 8, PLAIN_PADS = 16, FAR_TREES = 330, SHADED = 46, SHADOW = matchMedia('(pointer: coarse)').matches ? 2048 : 4096, SHADING_LEAVES = 0.55
const place = new THREE.Matrix4(), at = new THREE.Vector3()

function farTrees(land, material) {
  const most = Math.ceil(1.15 * trees.length * Math.PI * (FAR_TREES / TILE) ** 2)
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), material, most), tree = new THREE.InstancedBufferAttribute(new Float32Array(4 * most), 4), one = new THREE.Matrix4()
  mesh.geometry.setAttribute('tree', tree)
  Object.assign(mesh, { frustumCulled: false, count: 0 })
  land.add(mesh)
  const copies = [-1, 0, 1]
  return (x, z, baseX, baseZ) => {
    let n = 0
    for (const item of trees) for (const i of copies) for (const j of copies) {
      const dx = nearest(item.x - x) + i * TILE, dz = nearest(item.z - z) + j * TILE, far = Math.hypot(dx, dz)
      if (far > FAR_TREES || far < NEAR_TREES[0] - 14) continue
      mesh.setMatrixAt(n, one.makeTranslation(x + dx - baseX, item.y, z + dz - baseZ))
      tree.setXYZW(n++, item.turn, item.kind, item.size, (item.x * 7.3 + item.z * 3.1) % 1)
    }
    mesh.count = n
    mesh.instanceMatrix.needsUpdate = tree.needsUpdate = true
  }
}

function banks(land, material) {
  const cells = TILE, squares = [], position = new Float32Array(3 * (cells + 1) ** 2), uv = new Float32Array(2 * (cells + 1) ** 2), normal = new Float32Array(3 * (cells + 1) ** 2)
  for (let j = 0, o = 0; j <= cells; j++) for (let i = 0; i <= cells; i++, o++) {
    position.set([i, groundAt(i, j), j], 3 * o)
    normal.set(at.set(groundAt(i - 0.5, j) - groundAt(i + 0.5, j), 1, groundAt(i, j - 0.5) - groundAt(i, j + 0.5)).normalize().toArray(), 3 * o)
    uv.set([i / 2.2, j / 2.2], 2 * o)
    if (i < cells && j < cells) {
      const corners = [o, o + 1, o + cells + 1, o + cells + 2]
      const top = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].map(([a, b]) => groundAt(i + a, j + b)))
      squares.push({ top, index: [corners[0], corners[2], corners[1], corners[1], corners[2], corners[3]] })
    }
  }
  const geometry = new THREE.BufferGeometry()
  for (const [name, array, wide] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.BufferAttribute(array, wide))
  squares.sort((a, b) => b.top - a.top)
  geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(squares.flatMap(square => square.index)), 1))
  const mesh = new THREE.InstancedMesh(geometry, material, 9)
  Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
  land.add(mesh)
  const settle = (x, z, baseX, baseZ) => {
    const i0 = Math.floor(x / TILE), j0 = Math.floor(z / TILE)
    let n = 0
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) mesh.setMatrixAt(n++, place.makeTranslation((i0 + i) * TILE - baseX, 0, (j0 + j) * TILE - baseZ))
    mesh.instanceMatrix.needsUpdate = true
  }
  return { settle, /** what the water hides is left out, unless the bed itself can be seen */
    bare(on) {
      let shown = 0, most = squares.length
      while (shown < most) {
        const k = (shown + most) >> 1
        if (squares[k].top > level.value - 0.12) shown = k + 1
        else most = k
      }
      geometry.setDrawRange(0, on ? Infinity : 6 * shown)
    } }
}

export function createSwamp({ renderer, scene }) {
  const land = new THREE.Group(), sky = createSwampSky(), ground = groundMap(), [barkColour, slopes] = bark(), maps = { sprays: cypressSprays(), leaves: broadSprays(), moss: mossHanks(), fern: fernFronds(), bark: barkColour, slopes, ground: litter() }
  const looks = skins(maps), kinds = TRUNK.map((_, k) => growTree(k)), casts = (map, alphaTest) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest, side: THREE.DoubleSide }), cast = { cypress: casts(maps.sprays, 0.27), broad: casts(maps.leaves, 0.27), moss: casts(maps.moss, 0.35) }
  const near = kinds.map(({ wood, leaves, moss, broad }) => [
    { geometry: wood, material: looks.wood, range: [0, wood.userData.sturdy] }, { geometry: wood, material: looks.wood, range: [wood.userData.sturdy, Infinity], twigs: true },
    ...leaves ? [{ geometry: leaves, material: broad ? looks.broad : looks.cypress, depth: broad ? cast.broad : cast.cypress, shade: [0, 6 * Math.round(leaves.index.count / 6 * SHADING_LEAVES)] }] : [],
    { geometry: moss, material: looks.moss, depth: cast.moss },
  ])
  const water = createWater({ renderer, scene, ground, litter: maps.ground, ripple: ripples(), sunward: SUNWARD })
  const forest = stand(land, near, trunksNear, NEAR_TREES[1] + 3, 260, { fades: false, round: 7, fine: 26 }), distant = farTrees(land, pictureTrees(renderer, kinds, maps)), clearing = createClearing(forest.sorts, kinds)
  const bed = banks(land, looks.ground), motes = createMotes(), plain = (geometry, material) => [{ geometry, material }]
  const adrift = pad => Math.max(level.value, pad.bed + 0.02)
  const stands = [
    stand(land, [0, 1, 2].map(k => plain(growKnee(k), looks.timber)), kneesNear, 44, 500),
    stand(land, [plain(growLog(), looks.timber)], logsNear, 90, 40, { round: 5 }),
    stand(land, [0, 1].map(k => plain(growReeds(k), looks.reeds)), indexed(reeds), 52, 2600, { shadow: false }),
    stand(land, [plain(growFern(), looks.fern)], indexed(ferns), 42, 700, { shadow: false }),
    stand(land, [0, 1].map(k => plain(growLilies(k), looks.lilies)), indexed(lilies), PLAIN_PADS, 600, { shadow: false, mirrored: false, fades: false, lies: adrift }),
    stand(land, [0, 1].map(k => plain(growLilies(k, true), looks.lilies)), indexed(lilies), 60, 2200, { shadow: false, mirrored: false, from: PLAIN_PADS, lies: adrift }),
  ]
  stands.push(stand(land, [plain(growCarcass(), carcassHide())], indexed(carcasses), 34, 40, { mirrored: false, lies: adrift }))
  const driftwood = createDriftwood(land, growLog(), looks.timber), rot = createRot(land, water.ripples), house = createHouse(land), current = new THREE.Vector2()
  let t = 0
  const sun = new THREE.DirectionalLight(0xffdca8, 7.0), side = new THREE.Vector3().crossVectors(UP, SUNWARD).normalize(), over = new THREE.Vector3().crossVectors(SUNWARD, side)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(SHADOW)
  Object.assign(sun.shadow.camera, { left: -SHADED, right: SHADED, top: SHADED, bottom: -SHADED, near: 1, far: 190 })
  Object.assign(sun.shadow, { bias: -0.00018, normalBias: 0.03, radius: 2.5 })
  scene.environment = surroundings(renderer, sky)
  scene.environmentIntensity = 0.78
  sky.uniforms.uDisc.value = 1
  scene.add(sky.dome, land, water.mesh, motes.mesh, rot.mesh, sun, sun.target)
  sun.layers.enable(UNREFLECTED)
  const animals = createAnimals(land, water.ripples), last = new THREE.Vector2(Infinity, Infinity), lastFar = new THREE.Vector2(Infinity, Infinity), now = new THREE.Vector2(), base = new THREE.Vector2(), outlook = createOutlook(), middle = new THREE.Vector2(), seat = new THREE.Vector3()

  let laidAt = 0

  /** whether something standing at a place can throw its shadow into the part of the land where shadows are drawn */
  const throws = (x, z) => {
    const dx = x - middle.x, dz = z - middle.y
    return Math.abs(dx * side.x + dz * side.z) < SHADED + 9 && Math.abs(dx * over.x + dz * over.z) < SHADED + 24
  }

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
    driftwood, rot,
    sun, water, land, animals, sky, groundAt, trunksNear,
    /** `here` is where the boat is on the land; she herself stays at the middle of the scene, and is seen by `camera` */
    update(dt, here, ahead, boat, toBoat, camera) {
      const eye = camera.position
      wind.uTime.value += dt
      sky.uniforms.uTime.value += dt
      wind.uGust.value = 0.8 + 0.5 * Math.sin(wind.uTime.value * 0.31) * Math.sin(wind.uTime.value * 0.17 + 1)
      now.set(here.x + eye.x, here.y + eye.z)
      const moved = now.distanceTo(last) > MOVED
      if (moved) {
        last.copy(now)
        const { x, y } = base
        base.set(Math.round(here.x / TILE) * TILE, Math.round(here.y / TILE) * TILE)
        const beyond = 0.5 * Math.hypot(eye.x, eye.z)
        forest.settle(now.x, now.y, base.x, base.y, beyond)
        for (const one of stands) one.settle(here.x + 0.5 * eye.x, here.y + 0.5 * eye.z, base.x, base.y, 0)
        if (now.distanceTo(lastFar) > MOVED_FAR || x !== base.x || y !== base.y) {
          lastFar.copy(now)
          distant(now.x, now.y, base.x, base.y)
          bed.settle(now.x, now.y, base.x, base.y)
          house.settle(now.x, now.y, base.x, base.y)
        }
      }
      if (outlook.turned(camera) || moved || Math.abs(level.value - laidAt) > 0.015) {
        laidAt = level.value
        outlook.x = now.x - base.x
        outlook.z = now.y - base.y
        middle.set(here.x + ahead.x - base.x, here.y + ahead.y - base.y)
        for (const one of [forest, ...stands]) one.arrange(outlook, throws)
      }
      seat.set(here.x - base.x, 0, here.y - base.y)
      clearing(dt, eye, level.value, seat, boat.spread, !boat.aboard)
      land.position.set(base.x - here.x, -level.value, base.y - here.y)
      passing.uHeaded.value.set(Math.cos(boat.heading), Math.sin(boat.heading), boat.pace)
      const under = eye.y < 0
      bed.bare(eye.y < 0.3)
      motes.update(dt, under, here, eye)
      t += dt
      driftwood.update(dt, t, here, base)
      rot.update(dt, here, base, eye)
      house.update(dt, here, eye, boat.aboard)
      water.carry(flowAt(here.x, here.y, current).multiplyScalar(dt))
      aimSun(here, ahead)
      animals.update(dt, here, base, boat.blown)
      water.update(dt, here, boat, toBoat)
    },
  }
}
