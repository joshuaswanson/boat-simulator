import * as THREE from 'three'
import { haze } from './sea.js'
import { level } from './level.js'
import { UNREFLECTED } from './ripples.js'
import { createOutlook } from './swamp-stands.js'
import { SUNWARD, TILE, daylightAt, groundMap, plan } from './venice-land.js'
import { AIR, createSky, surroundings } from './town-sky.js'
import { createShade } from './venice-shade.js'
import { plots } from './masonry.js'
import { createSkin, time, withoutTheFallen } from './venice-skin.js'
import { createParts } from './venice-parts.js'
import { buildHouses } from './venice-houses.js'
import { layStone } from './venice-stonework.js'
import { layMoorings } from './venice-moorings.js'
import { createWater } from './town-water.js'
import { createBed } from './venice-bed.js'
import { createAdrift } from './venice-adrift.js'
import { createCrush } from './venice-crush.js'
import { createRuins } from './venice-ruins.js'

const AROUND = [-2, -1, 0, 1, 2].flatMap(i => [-2, -1, 0, 1, 2].map(j => [i * TILE, j * TILE])), COPIES = AROUND.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) <= TILE), GIANT = 60, UP = new THREE.Vector3(0, 1, 0)
const FAR = 300, FINE_ONLY = 95, DETAILED = 105, BOATS_NEAR = 45, AFLOAT_TO = 260, MOVED = 1.5, RESETTLED = 12, ON_ROOFS = { chimney: 0.3, aerial: 0.1, altana: 1.5 }, THROWS = /balcony|chimney|altana|washing|gothic|lantern|lamp|tree/, LEAVES = /flowers|tree/
/** the town never changes once the graphics card has it */
const letGo = geometry => { for (const held of [geometry.index, ...Object.values(geometry.attributes)]) if (!held.isInstancedBufferAttribute) held.onUpload(function () { this.array = null }) }
const at = new THREE.Vector3(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ahead_ = new THREE.Vector3(1, 0, 0)

/** many of one thing, whose places are written anew whenever the view changes */
function crowd(group, geometry, material, most) {
  const mesh = new THREE.InstancedMesh(geometry, material, most), paint = new THREE.InstancedBufferAttribute(new Float32Array(4 * most).fill(1), 4), whose = new THREE.InstancedBufferAttribute(new Float32Array(most), 1)
  geometry.setAttribute('paint', paint)
  geometry.setAttribute('whose', whose)
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true, count: 0 })
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  group.add(mesh)
  return {
    mesh, most, count: 0,
    add({ places, paints }, x, z, id) {
      const many = Math.min(paints.length / 4, most - this.count), into = mesh.instanceMatrix.array
      for (let k = 0; k < many; k++) {
        const o = 16 * (this.count + k)
        for (let i = 0; i < 16; i++) into[o + i] = places[16 * k + i]
        into[o + 12] += x
        into[o + 14] += z
      }
      paint.array.set(many * 4 === paints.length ? paints : paints.subarray(0, 4 * many), 4 * this.count)
      whose.array.fill(id, this.count, this.count + many)
      this.count += many
    },
    done() {
      mesh.count = this.count
      mesh.visible = this.count > 0
      for (const [held, wide] of [[mesh.instanceMatrix, 16], [paint, 4], [whose, 1]]) {
        held.clearUpdateRanges()
        held.addUpdateRange(0, wide * this.count)
        held.needsUpdate = true
      }
      this.count = 0
    },
  }
}

export async function createVenice({ renderer, scene, fine, spray, drift }) {
  const land = new THREE.Group(), afloat = new THREE.Group(), sky = createSky(SUNWARD), ground = groundMap(), { material, leafy, uniforms } = await createSkin(renderer, ground)
  const town = plots(TILE), fittings = buildHouses(town), grounds = layStone(town), { posts, boats, postShapes, boatShapes } = layMoorings(), parts = createParts(), stretches = [], solids = []
  const lay = (pile, own, from, to, { casts = true, mirrored = true } = {}) => {
    if (!pile.index.length) return
    const geometry = pile.geometry()
    geometry.computeBoundingSphere()
    letGo(geometry)
    if (casts) solids.push(geometry)
    const { center, radius } = geometry.boundingSphere
    for (const [x, z] of to === Infinity ? AROUND : COPIES) {
      const mesh = new THREE.Mesh(geometry, own)
      mesh.receiveShadow = true
      mesh.position.set(x, 0, z)
      if (!mirrored) mesh.layers.set(UNREFLECTED)
      land.add(mesh)
      stretches.push({ mesh, outer: Math.max(Math.abs(x), Math.abs(z)) > TILE, x: center.x + x, z: center.z + z, from: from && from + radius, to: to + radius })
    }
  }
  for (const pile of grounds) lay(pile, material, 0, Infinity)
  for (const { base, fine: small, leaves, sprays } of town.all) {
    lay(base, material, 0, Infinity)
    lay(small, material, 0, DETAILED, { mirrored: false })
    lay(leaves, leafy, 0, DETAILED)
    lay(sprays, leafy, DETAILED, 420, { casts: false })
  }
  const total = {}, NEAR = fine > 2048 ? 34 : 22
  for (const side of fittings) for (const [name, part] of Object.entries(side.parts)) {
    Object.assign(part, { places: new Float32Array(part.places), paints: new Float32Array(part.paints) })
    total[name] = (total[name] ?? 0) + part.paints.length / 4
  }
  const crowds = {}
  for (const [name, [close, plain]] of Object.entries(parts)) {
    const many = total[name] ?? 0
    const own = LEAVES.test(name) ? leafy : material
    if (many) crowds[name] = { close: crowd(land, close.geometry(), own, Math.min(2 * many + 8, plain ? 420 : 900)), plain: plain && crowd(land, plain.geometry(), own, Math.min(4 * many + 8, 3600)) }
  }
  const standing = new THREE.Group(), placed = [], shadows = {}
  for (const geometry of solids) standing.add(new THREE.Mesh(geometry))
  for (const [name, [close, plain]] of Object.entries(parts)) if (total[name] && THROWS.test(name)) {
    const mesh = new THREE.InstancedMesh((plain ?? close).geometry(), material, total[name])
    let k = 0
    for (const side of fittings) if (side.parts[name]) { mesh.instanceMatrix.array.set(side.parts[name].places, 16 * k); k += side.parts[name].paints.length / 4 }
    mesh.frustumCulled = false
    shadows[name] = mesh
    standing.add(mesh)
  }
  const rows = (group, shape, pile, things, many, reach) => {
    const own = things.filter(thing => thing.shape === shape), mesh = new THREE.InstancedMesh(pile.geometry(), material, many ?? own.length * 9), paint = new THREE.InstancedBufferAttribute(new Float32Array(4 * mesh.count).fill(1), 4)
    mesh.geometry.setAttribute('paint', paint)
    Object.assign(mesh, { frustumCulled: false, receiveShadow: true })
    group.add(mesh)
    return { mesh, own, reach, paint, most: mesh.count }
  }
  const poles = postShapes.map((pile, shape) => rows(land, shape, pile, posts, null, 260)), moored = boatShapes.map(([fine_, plain], shape) => ({ near: rows(afloat, shape, fine_, boats, 24), far: rows(afloat, shape, plain, boats) }))
  for (const { mesh, own } of poles) {
    const once = new THREE.InstancedMesh(mesh.geometry, material, own.length)
    once.frustumCulled = false
    standing.add(once)
    placed.push(() => own.forEach((post, k) => once.setMatrixAt(k, post.matrix)))
  }
  for (const { far: { mesh, own } } of moored) {
    const once = new THREE.InstancedMesh(mesh.geometry, material, own.length)
    once.frustumCulled = false
    standing.add(once)
    placed.push(() => own.forEach(({ x, z, a, down = 0 }, k) => once.setMatrixAt(k, matrix.makeRotationY(a).setPosition(x, -down, z))))
  }

  const sun = new THREE.DirectionalLight(0xffe2b8, 5.4), shade = createShade({ renderer, sun, fine, gone: withoutTheFallen })
  let sprawls = false
  const throwShadow = () => {
    for (const put of placed) put()
    shade.draw(standing)
    standing.traverse(o => { if (o.isInstancedMesh) o.dispose() })
  }
  throwShadow()
  const around = scene.environment = surroundings(renderer, sky), water = createWater({ renderer, scene, tile: TILE, sunward: SUNWARD, ground, sky: uniforms.uSky.value, bounce: uniforms.uBounce.value, noise: uniforms.uNoise.value })
  for (const own of [material, leafy, water.material]) Object.assign(own, { envMap: around, envMapIntensity: 1.75 })
  const bed = createBed({ ground, noise: uniforms.uNoise.value }), MURK = [0.088, 0.108, 0.062]
  Object.assign(bed.material, { envMap: around, envMapIntensity: 1.2 })
  const warmth = new THREE.AmbientLight(0xffd2a0, 0)
  scene.add(warmth, sky.dome, land, afloat, water.mesh, bed.group, sun, sun.target, shade.town)
  for (const light of [sun, shade.town]) light.layers.enable(UNREFLECTED)

  const ruins = createRuins({ land, material, spray, drift, water }), adrift = createAdrift({ boats, posts, ruins }), crush = createCrush({ renderer, boats, adrift, land, material, ruins }), outlook = createOutlook(), base = new THREE.Vector2(), now = new THREE.Vector2(), last = new THREE.Vector2(Infinity, Infinity), settledAt = new THREE.Vector2(Infinity, Infinity), airy = [...haze.hazeAir.value]
  standing.add(crush.lying)
  let close = [], brightness = 1

  /** which sides of which houses are near enough to matter at all */
  function settle() {
    settledAt.copy(now)
    base.set(Math.floor(now.x / TILE) * TILE, Math.floor(now.y / TILE) * TILE)
    close = []
    for (const side of fittings) for (const [x, z] of COPIES) {
      const dx = side.x + x + base.x - now.x, dz = side.z + z + base.y - now.y
      if (Math.hypot(dx, dz) < FAR + RESETTLED) close.push({ side, x, z })
    }
  }
  /** takes down whatever stood on a roof that is no longer there; true if anything did */
  function unroof() {
    let fell = false
    for (const name of Object.keys(total)) if (ON_ROOFS[name.replace(/\d+$/, '')]) {
      const reach = ON_ROOFS[name.replace(/\d+$/, '')], left = new Map()
      for (const { parts: own } of fittings) {
        const part = own[name]
        if (!part) continue
        const stays = [...part.paints.keys()].filter(k => k % 4 === 0).map(k => k / 4).filter(k => {
          const x = part.places[16 * k + 12], z = part.places[16 * k + 14]
          return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([i, j]) => crush.roofed(x + i * reach, z + j * reach))
        })
        left.set(part, stays)
      }
      let k = 0
      const all = [...left]
      if (all.every(([part, stays]) => 4 * stays.length === part.paints.length)) continue
      fell = true
      for (const [part, stays] of all) {
        part.places = Float32Array.from(stays.flatMap(at => [...part.places.subarray(16 * at, 16 * at + 16)]))
        part.paints = Float32Array.from(stays.flatMap(at => [...part.paints.subarray(4 * at, 4 * at + 4)]))
        if (!shadows[name]) continue
        shadows[name].instanceMatrix.array.set(part.places, 16 * k)
        k += stays.length
      }
      if (shadows[name]) Object.assign(shadows[name], { count: k }).instanceMatrix.needsUpdate = true
    }
    return fell
  }
  function arrange(eye) {
    const ex = now.x - base.x, ez = now.y - base.y, seen = []
    outlook.x = ex
    outlook.z = ez
    crush.seenFrom(ex, ez)
    for (const one_ of close) {
      const { side, x, z } = one_, dx = ex - side.x - x, dz = ez - side.z - z, far = Math.hypot(dx, dz)
      if (far > FAR || dx * side.nx + dz * side.nz < -1.2 || !outlook.holds(side.x + x, side.z + z, side.round + 1)) continue
      one_.far = Math.max(far - side.round, 0)
      seen.push(one_)
    }
    seen.sort((a, b) => a.far - b.far)
    for (const { side, x, z, far } of seen) for (const name in side.parts) {
      const { close: fineOnes, plain } = crowds[name]
      if (plain && (far > NEAR || fineOnes.count + 12 > fineOnes.most)) plain.add(side.parts[name], x, z, side.whose)
      else if (plain || far < FINE_ONLY) fineOnes.add(side.parts[name], x, z, side.whose)
    }
    for (const { close: fineOnes, plain } of Object.values(crowds)) { fineOnes.done(); plain?.done() }
    for (const { mesh, outer, x, z, from, to } of stretches) {
      const far = Math.hypot(x - ex, z - ez)
      mesh.visible = far >= from && far < to && (sprawls || !outer)
    }
    stake()
  }
  function stake() {
    const ex = now.x - base.x, ez = now.y - base.y
    for (const { mesh, own, reach } of poles) {
      let k = 0
      for (const post of own) for (const [x, z] of COPIES) if (Math.hypot(post.x + x - ex, post.z + z - ez) < reach) {
        const { elements } = matrix.copy(post.matrix)
        mesh.setMatrixAt(k++, matrix.setPosition(elements[12] + x, elements[13], elements[14] + z))
      }
      mesh.count = k
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  function rock(t) {
    const ex = now.x - base.x, ez = now.y - base.y
    for (const { near, far } of moored) {
      let close_ = 0, away = 0
      for (const { x, z, a, seed, cloth, down = 0, heel = 0 } of far.own) for (const [i, j] of COPIES) {
        const off = Math.hypot(x + i - ex, z + j - ez)
        if (off > AFLOAT_TO) continue
        const p = seed * 60, c = Math.cos(a), s = Math.sin(a), slides = 0.05 * Math.sin(t * 0.37 + p), fine_ = off < BOATS_NEAR && close_ < near.most, { mesh, paint } = fine_ ? near : far, k = fine_ ? close_++ : away++
        turn.setFromAxisAngle(UP, a).multiply(tilt.setFromAxisAngle(ahead_, heel + 0.020 * Math.sin(t * 1.3 + p) + 0.012 * Math.sin(t * 2.1 + 2 * p)))
        mesh.setMatrixAt(k, matrix.compose(at.set(x + i + slides * c, -down + 0.022 * Math.sin(t * 1.05 + 3 * p) + 0.010 * Math.sin(t * 2.3 + p), z + j - slides * s), turn, one))
        paint.setXYZ(k, ...cloth)
      }
      for (const [{ mesh, paint }, many] of [[near, close_], [far, away]]) {
        mesh.count = many
        mesh.visible = many > 0
        mesh.instanceMatrix.needsUpdate = paint.needsUpdate = true
      }
    }
  }

  return {
    sun, water, land, sky, material, ruins, adrift, crush, throwShadow,
    fit(hull, shape) {
      water.fit(hull, shape)
      shade.fit(shape.length, shape.high)
      sprawls = shape.length > GIANT
      airy[3] = sprawls ? 640 : AIR.clear
      settledAt.set(Infinity, Infinity)
      const inMirror = sprawls ? UNREFLECTED : 0
      for (const { close: fineOnes, plain } of Object.values(crowds)) for (const one of [fineOnes, plain]) one?.mesh.layers.set(inMirror)
      for (const { mesh, outer } of stretches) if (outer) mesh.layers.set(UNREFLECTED)
    },
    /** `here` is where the boat is on the land; she herself stays at the middle of the scene, and is seen by `camera` */
    update(dt, here, ahead, boat, toBoat, camera) {
      const eye = camera.position
      time.value = (time.value + dt) % 3600
      sky.uniforms.uTime.value += dt
      now.set(here.x + eye.x, here.y + eye.z)
      const resettled = now.distanceTo(settledAt) > RESETTLED, moved = now.distanceTo(last) > MOVED
      if (resettled) settle()
      if (outlook.turned(camera) || moved || resettled) {
        last.copy(now)
        arrange(eye)
      }
      const { leaning, changed } = adrift.update(dt)
      if (leaning) stake()
      const settled = crush.settle(dt), bared = crush.undermined && unroof()
      if (bared) arrange(eye)
      if (settled || bared || changed || ruins.fell) throwShadow()
      ruins.fell = false
      rock(time.value)
      land.position.set(base.x - here.x, -level.value, base.y - here.y)
      afloat.position.set(base.x - here.x, 0, base.y - here.y)
      ruins.update(dt, here, base)
      const about = daylightAt(here.x, here.y), under = eye.y < 0
      brightness += (0.35 + 0.65 * about.sky + 0.9 * about.bounce - brightness) * (1 - Math.exp(-1.5 * dt)) * (dt ? 1 : 0)
      scene.environmentIntensity = 1.5 * brightness
      warmth.intensity = 0.3 + 5 * about.bounce
      const lit = Math.exp(0.16 * Math.min(eye.y, 0)) * (0.45 + 0.55 * about.sky)
      haze.hazeAir.value.set(under ? [...MURK.map(c => c * lit), 4.6] : airy)
      sky.dome.visible = !under
      bed.update(eye, here, under, about.sky)
      haze.hazeSun.value[2] = under ? 0 : 0.35
      shade.watch(boat.aboard ? eye : null)
      shade.aim(here)
      water.update(dt, here, boat, toBoat)
    },
  }
}
