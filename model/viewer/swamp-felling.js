import * as THREE from 'three'
import { TILE, TRUNK, chance, groundAt, level, nearest, trunksNear } from './swamp-land.js'
import { downed, landChanged, trunkGirth } from './swamp-solid.js'
import { flowAt } from './swamp-flow.js'
import { Shape } from './swamp-plants.js'
import { createWounds } from './wounds.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, { PI, cos, sin, hypot, max, min, random, sqrt } = Math
const UP = new THREE.Vector3(0, 1, 0), FALLS = 9.81, SNAG = 4, MOST = 12, PIECES = 160, LASTS = 45, SIDES = 72
/** kilojoules that snap a living trunk 0.3 m thick, how they grow with its thickness, and what share a dead one can bear */
const SNAPS = 150, STOUTER = 2.7, ROTTEN = 0.2
const SCARS_FROM = 1.5, GREEN = 0.85

const stoutAt = tree => TRUNK[tree.kind] * tree.size * 1.15
export const breaking = tree => SNAPS * (2 * stoutAt(tree) / 0.3) ** STOUTER * (tree.kind === SNAG ? ROTTEN : 1)

/** Parts a tree in two along a ragged line round its trunk. Returns what stands, what falls, and the torn wood that shows on each. */
function parted(geometry, at, thick, seed) {
  const { index, attributes } = geometry, { position } = attributes, pick = chance(seed), turns = [pick() * 6.28, pick() * 6.28, pick() * 6.28], sturdy = geometry.userData.sturdy
  const heart = new THREE.Vector2()
  let met = 0
  for (let i = 0; i < position.count; i++) if (Math.abs(position.getY(i) - at) < 0.8 && hypot(position.getX(i), position.getZ(i)) < 3 * thick) { heart.x += position.getX(i); heart.y += position.getZ(i); met++ }
  heart.divideScalar(max(met, 1))
  const line = a => at + thick * (0.42 * sin(a + turns[0]) + 0.20 * sin(3 * a + turns[1]) + 0.13 * sin(8 * a + turns[2]))
  const names = Object.keys(attributes).filter(name => name !== 'shown'), more = Object.fromEntries(names.map(name => [name, []])), ring = [], had = position.count
  const over = i => position.getY(i) - line(Math.atan2(position.getZ(i) - heart.y, position.getX(i) - heart.x))
  let next = had
  const between = (a, b, t) => {
    for (const name of names) for (let k = 0; k < attributes[name].itemSize; k++) more[name].push(lerp(attributes[name].getComponent(a, k), attributes[name].getComponent(b, k), t))
    const [x, y, z] = more.position.slice(-3)
    ring.push({ a: Math.atan2(z - heart.y, x - heart.x), r: hypot(x - heart.x, z - heart.y), y })
    return next++
  }
  const below = [], above = []
  let aboveSturdy = 0
  for (let i = 0; i < index.count; i += 3) {
    if (i === sturdy) aboveSturdy = above.length
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], heights = corners.map(c => position.getY(c))
    if (min(...heights) > at + 1.2 * thick) { above.push(...corners); continue }
    if (max(...heights) < at - 1.2 * thick) { below.push(...corners); continue }
    const off = corners.map(over), under = [], upper = []
    corners.forEach((c, k) => {
      const d = corners[(k + 1) % 3], p = off[k], q = off[(k + 1) % 3];
      (p < 0 ? under : upper).push(c)
      if (p < 0 !== q < 0) { const cut = between(c, d, p / (p - q)); under.push(cut); upper.push(cut) }
    })
    for (const [part, list] of [[under, below], [upper, above]]) for (let k = 1; k < part.length - 1; k++) list.push(part[0], part[k], part[k + 1])
  }
  const whole = new THREE.BufferGeometry()
  for (const name of names) {
    const { array, itemSize } = attributes[name], all = new Float32Array(array.length + more[name].length)
    all.set(array)
    all.set(more[name], array.length)
    whole.setAttribute(name, new THREE.BufferAttribute(all, itemSize))
  }
  whole.setAttribute('shown', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1))
  const using = list => { const part = new THREE.BufferGeometry(); for (const [name, attribute] of Object.entries(whole.attributes)) part.setAttribute(name, attribute); return part.setIndex(new THREE.BufferAttribute(Uint32Array.from(list), 1)) }
  ring.sort((p, q) => p.a - q.a)
  return { stump: using(below), top: using(above.slice(0, aboveSturdy)), twigs: using(above.slice(aboveSturdy)), torn: [1, -1].map(way => tornWood(ring, heart, at, thick, way, pick)) }
}

/** the pale ragged end of a snapped trunk, with long splinters standing out of it `way` up or down */
function tornWood(ring, heart, at, thick, way, pick) {
  const place = [], paint = [], ROWS = 12, rim = Array.from({ length: SIDES }, (_, k) => {
    const a = -PI + 2 * PI * k / SIDES, after = ring.findIndex(one => one.a >= a), q = ring[max(after, 0)], p = ring[after > 0 ? after - 1 : ring.length - 1], gap = (q.a - p.a + 4 * PI) % (2 * PI) || 1, t = clamp((a - p.a + 4 * PI) % (2 * PI) / gap, 0, 1)
    return { a, r: lerp(p.r, q.r, t), y: lerp(p.y, q.y, t) }
  })
  const torn = Array.from({ length: ROWS * SIDES }, () => pick() ** 3), tilts = [pick() * 6.28, pick() * 6.28], point = (j, k) => {
    const { a, r, y } = rim[k % SIDES], t = (j / ROWS) ** 0.8, out = r * (1 - t), slope = thick * 0.22 * (sin(2 * a + tilts[0]) * (1 - t) + sin(a + tilts[1]) * t * (1 - t) * 2), lift = j && j < ROWS ? way * thick * (0.34 * torn[j * SIDES + k % SIDES] - 0.05) : 0
    return [heart.x + out * cos(a), j ? lerp(y, at, min(1.6 * t, 1)) + slope * min(4 * t, 1) + lift : y, heart.y + out * sin(a)]
  }
  const tone = () => { const t = 0.70 + 0.5 * pick(); return [0.44 * t, 0.315 * t, 0.185 * t] }
  const face = (...points) => { const c = tone(); for (const p of way > 0 ? points.reverse() : points) { place.push(...p); paint.push(...c) } }
  for (let j = 0; j < ROWS; j++) for (let k = 0; k < SIDES; k++) {
    face(point(j, k), point(j, k + 1), point(j + 1, k + 1))
    if (j < ROWS - 1) face(point(j, k), point(j + 1, k + 1), point(j + 1, k))
  }
  for (let n = 0; n < 60; n++) {
    const { a, r, y } = rim[Math.floor(pick() * SIDES)], out = r * (0.35 + 0.60 * sqrt(pick())), x = heart.x + out * cos(a), z = heart.y + out * sin(a), wide = thick * (0.06 + 0.15 * pick()), slim = wide * (0.18 + 0.3 * pick()), high = way * thick * (0.22 + 0.85 * pick() ** 2.6), foot = lerp(at, y, (out / r) ** 2) - 0.15 * way * thick
    const at2 = (along, over, up) => [x - along * sin(a) + over * cos(a) + 0.12 * up * sin(5 * n), foot + up, z + along * cos(a) + over * sin(a) + 0.12 * up * cos(3 * n)]
    const TEETH = 4, tops = Array.from({ length: TEETH + 1 }, (_, k) => high * (0.45 + 0.55 * pick()) * (k % 2 ? 1 : 0.72))
    for (let k = 0; k < TEETH; k++) {
      const s0 = wide * (2 * k / TEETH - 1), s1 = wide * (2 * (k + 1) / TEETH - 1), narrow = 0.55
      face(at2(s0, slim, 0), at2(s0 * narrow, 0.1 * slim, tops[k]), at2(s1 * narrow, 0.1 * slim, tops[k + 1]))
      face(at2(s0, slim, 0), at2(s1 * narrow, 0.1 * slim, tops[k + 1]), at2(s1, slim, 0))
      face(at2(s1, -slim, 0), at2(s1 * narrow, -0.1 * slim, tops[k + 1]), at2(s0 * narrow, -0.1 * slim, tops[k]))
      face(at2(s1, -slim, 0), at2(s0 * narrow, -0.1 * slim, tops[k]), at2(s0, -slim, 0))
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(place, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(paint, 3))
  geometry.computeVertexNormals()
  return geometry
}

/** wood torn along its grain, which runs the way the trunk does */
function tornFibres(material) {
  material.customProgramCacheKey = () => 'swamp torn'
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrain;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrain = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vGrain;
      float lot_(vec3 c) { c = fract(c * vec3(0.1031, 0.1030, 0.0973)); c += dot(c, c.yxz + 33.33); return fract((c.x + c.y) * c.z); }
      float grain_(vec3 p) {
        vec3 c = floor(p), f = p - c;
        f = f * f * (3.0 - 2.0 * f);
        vec2 o = vec2(1.0, 0.0);
        return mix(mix(mix(lot_(c), lot_(c + o.xyy), f.x), mix(lot_(c + o.yxy), lot_(c + o.xxy), f.x), f.y), mix(mix(lot_(c + o.yyx), lot_(c + o.xyx), f.x), mix(lot_(c + o.yxx), lot_(c + 1.0), f.x), f.y), f.z);
      }`).replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        float fine_ = grain_(vGrain * vec3(150.0, 9.0, 150.0)), coarse_ = grain_(vGrain * vec3(38.0, 4.0, 38.0) + 7.0), old_ = grain_(vGrain * 6.0 + 20.0);
        diffuseColor.rgb *= 0.45 + 0.55 * fine_ + 0.45 * coarse_;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.52, 0.44), smoothstep(0.45, 0.75, old_));
      }`)
  }
  return material
}

/** what a blow shakes out of a tree: sprays of leaves, hanks of moss, and splinters of its trunk */
function createShed(land, looks, raw, spray, drift) {
  const flat = (wide, long, cell) => {
    const shape = new Shape()
    shape.card(new THREE.Vector3(0, 0, -long / 2), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), long, wide, cell, UP, { bend: 0.12 * long, gives: 0, pieces: 3 })
    return shape.build()
  }
  /** long shreds, ragged at both ends */
  const stick = new THREE.CylinderGeometry(0.020, 0.024, 0.34, 6, 5).toNonIndexed(), own = stick.attributes.position
  for (let i = 0; i < own.count; i++) {
    const y = own.getY(i) / 0.17, a = Math.atan2(own.getZ(i), own.getX(i)), ends = 1 - 0.85 * smoothstep(Math.abs(y), 0.35, 1)
    own.setXYZ(i, own.getX(i) * ends * 1.5 + 0.02 * y * y, own.getY(i) * (1 + 0.35 * sin(3 * a + y) * (Math.abs(y) > 0.9 ? 1 : 0)), own.getZ(i) * ends * 0.5 + 0.012 * sin(3 * y))
  }
  stick.computeVertexNormals()
  stick.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: own.count }, () => [0.42, 0.31, 0.19]).flat(), 3))
  const hank = new Shape()
  for (let k = 0; k < 9; k++) {
    const a = 2.4 * k, down = k < 6 ? -1 : 0.55, way = new THREE.Vector3(0.45 * cos(a), down, 0.45 * sin(a)).normalize(), across = new THREE.Vector3(-sin(a), 0, cos(a)), from = way.clone().multiplyScalar(-0.07)
    hank.card(from, way, across, (k < 6 ? 0.36 : 0.16) + 0.05 * (k % 4), 0.13, [0.25 * (k % 4), 1, 0.25, -0.62], new THREE.Vector3(cos(a), 0.3, sin(a)).normalize(), { gives: 0, bend: 0.10 * (k % 3), pieces: 4 })
  }
  const tone = new THREE.Color(), sorts = { cypress: [flat(0.55, 0.6, [0, 0, 0.5, 0.5]), looks.cypress, 1.3], broad: [flat(0.5, 0.55, [0.5, 0, 0.5, 0.5]), looks.broad, 1.7], moss: [hank.build(), looks.moss, 2.6], splinter: [stick, raw, 60] }
  for (const name of Object.keys(sorts)) {
    const [geometry, material, terminal] = sorts[name], mesh = new THREE.InstancedMesh(geometry, material, PIECES)
    geometry.setAttribute('shown', new THREE.InstancedBufferAttribute(new Float32Array(PIECES).fill(1), 1))
    Object.assign(mesh, { count: 0, frustumCulled: false, receiveShadow: true, visible: false })
    land.add(mesh)
    if (name === 'moss') for (let k = 0; k < PIECES; k++) mesh.setColorAt(k, tone.setScalar(0.45 + 0.3 * random()))
    sorts[name] = { mesh, terminal, pieces: [], next: 0 }
  }
  const place = new THREE.Matrix4(), at = new THREE.Vector3(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), spun = new THREE.Quaternion(), lying = new THREE.Quaternion(), flow = new THREE.Vector2(), flatOut = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), PI / 2)
  return {
    drop(name, x, y, z, vx, vy, vz, grown = 1) {
      const sort = sorts[name]
      sort.pieces[sort.next] = { x, y, z, vx, vy, vz, grown, narrow: name === 'splinter' ? 0.4 + 1.3 * random() : 1, turn: name === 'moss' ? new THREE.Quaternion().setFromAxisAngle(UP, 6.28 * random()) : new THREE.Quaternion().random(), spin: name === 'moss' ? UP : new THREE.Vector3().randomDirection(), rate: name === 'moss' ? 1 : 1.5 + 4 * random(), beat: 6.28 * random(), age: 0, down: false, way: 6.28 * random() }
      sort.next = (sort.next + 1) % PIECES
    },
    update(dt, base) {
      for (const { mesh, terminal, pieces } of Object.values(sorts)) {
        mesh.visible = pieces.length > 0
        if (!mesh.visible) continue
        let n = 0
        for (const one of pieces) {
          one.age += dt
          if (one.age > LASTS + 4) continue
          const floor = max(groundAt(one.x, one.z), level.value) + 0.015
          if (!one.down) {
            const drag = FALLS / terminal ** 2, pace = hypot(one.vx, one.vy, one.vz), slows = Math.exp(-drag * pace * dt), flutter = terminal < 10 ? 0.9 : 0
            one.vx = one.vx * slows + flutter * sin(3.1 * one.age + one.beat) * dt * 3
            one.vz = one.vz * slows + flutter * cos(2.6 * one.age + one.beat) * dt * 3
            one.vy = one.vy * slows - FALLS * dt
            one.x += one.vx * dt
            one.y += one.vy * dt
            one.z += one.vz * dt
            one.turn.premultiply(spun.setFromAxisAngle(one.spin, one.rate * dt))
            if (one.y < floor) Object.assign(one, { down: true, y: floor })
          } else {
            one.y = floor - 0.12 * max(one.age - LASTS, 0)
            if (floor < level.value + 0.02) {
              flowAt(one.x, one.z, flow)
              one.x += flow.x * dt
              one.z += flow.y * dt
            }
            one.turn.slerp(mesh === sorts.moss.mesh || mesh === sorts.splinter.mesh ? lying.setFromAxisAngle(UP, one.way).multiply(flatOut) : lying.setFromAxisAngle(UP, one.way), 1 - Math.exp(-5 * dt))
          }
          mesh.setMatrixAt(n++, place.compose(at.set(one.x - base.x, one.y, one.z - base.y), one.turn, size.set(one.grown * one.narrow, one.grown, one.grown * one.narrow * (one.down && mesh === sorts.moss.mesh ? 0.2 : 1))))
        }
        mesh.count = n
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    spatter(x, z, here, much) {
      for (let k = 0; k < 6 + 16 * much; k++) spray.emit(at.set(x - here.x + 1.2 * (random() - 0.5), 0.05, z - here.y + 1.2 * (random() - 0.5)), size.set(2.6 * (random() - 0.5) - drift.x, (1 + 3.4 * random()) * (0.5 + much), 2.6 * (random() - 0.5) - drift.y), 0.9, random() < 0.3 ? 'sheet' : 'drop', 0.3 + 0.8 * much)
    },
  }
}

/** Trees that boats have run into: scarred, shaken, or snapped off and lying where they fell. */
export function createFelling({ land, kinds, looks, forest, ripples, spray, drift }) {
  const raw = tornFibres(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: THREE.DoubleSide })), shed = createShed(land, looks, raw, spray, drift), wounds = createWounds(), scarred = new Map(), shaken = new Map(), fallen = []
  const turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), axis = new THREE.Vector3(), place = new THREE.Matrix4(), from = new THREE.Vector3(), toward = new THREE.Vector3()
  let heardFall = null
  const barks = kinds.map(({ wood }) => {
    const bark = new THREE.BufferGeometry(), { array } = wood.index
    for (const name of ['position', 'normal']) bark.setAttribute(name, wood.attributes[name])
    return bark.setIndex(new THREE.BufferAttribute(array.slice(0, wood.userData.sturdy), 1))
  })

  const leafOf = tree => kinds[tree.kind].broad ? 'broad' : 'cypress'
  /** things come down from all over the crown, the more of them the harder it is shaken */
  function rain(tree, x, z, share) {
    const { tall, crown, reach, leaves } = kinds[tree.kind], many = share * tree.size
    const one = (name, grown) => {
      const a = 6.283 * random(), up = lerp(crown, 0.95, random() ** 1.3), r = reach * tree.size * sqrt(random()) * (1.1 - 0.7 * up)
      shed.drop(name, x + r * cos(a), tree.y + up * tall * tree.size, z + r * sin(a), 0.8 * (random() - 0.5), 0, 0.8 * (random() - 0.5), grown)
    }
    if (leaves) for (let k = 0; k < 70 * many; k++) one(leafOf(tree), 0.5 + 0.7 * random())
    for (let k = 0; k < 22 * many * (tall > 15 ? 1 : 0.5); k++) one('moss', 0.6 + 0.8 * random())
  }

  function chips({ x, z, nx, nz, hit, slide }, high, many) {
    for (let k = 0; k < many; k++) {
      const kick = hit * (0.1 + 0.4 * random()), along = 0.4 * slide * random() + 0.3 * hit * (random() - 0.5)
      shed.drop('splinter', x + 0.3 * nx, high + 0.3 * (random() - 0.5), z + 0.3 * nz, nx * kick + nz * along, 0.4 * hit * random(), nz * kick - nx * along, 0.25 + 1.3 * random() ** 2.5)
    }
  }

  function scar(tree, { nx, nz, hit, slide }, high, severity) {
    let proxy = scarred.get(tree)
    if (!proxy) {
      proxy = new THREE.Mesh(barks[tree.kind], raw)
      proxy.position.set(tree.x, tree.y, tree.z)
      proxy.rotation.y = tree.turn
      proxy.scale.setScalar(tree.size)
      proxy.layers.mask = 0
      land.add(proxy)
      scarred.set(tree, proxy)
    }
    const thick = trunkGirth(tree)
    proxy.position.set(tree.x, tree.y, tree.z)
    land.updateWorldMatrix(true, false)
    toward.set(-nx, 0, -nz)
    from.set(tree.x, high, tree.z).addScaledVector(toward, -4 * thick - 1)
    land.localToWorld(from)
    proxy.layers.mask = 1
    wounds.open(proxy, from, toward, { severity: clamp(0.25 + severity, 0, 1), size: clamp(thick * (0.5 + 0.9 * severity), 0.12, 0.8), raked: min(Math.abs(slide) / hit, 3), of: 'bark', most: 0 })
    proxy.layers.mask = 0
  }

  /** It goes the way it was pushed, or through the nearest gap between its neighbours; with no gap it lodges against one of them. */
  function pathFor(tree, pushed, long, thick) {
    let best = null
    for (const off of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.65, -0.65, 0.85, -0.85]) {
      const a = pushed + off, c = cos(a), s = sin(a)
      let free = Infinity
      trunksNear(tree.x, tree.z, long, (other, dx, dz) => {
        if (other === tree) return
        const along = dx * c + dz * s
        if (along > 0.4 && Math.abs(dx * s - dz * c) < TRUNK[other.kind] * other.size + thick + 0.15) free = min(free, along)
      })
      if (!best || free > best.free) best = { a, free }
      if (free === Infinity) break
    }
    return best
  }

  function fell(tree, blow, high, tonnes) {
    const kind = kinds[tree.kind], cut = (high - tree.y) / tree.size, thick = stoutAt(tree), { stump, top, twigs, torn } = parted(kind.wood, cut, TRUNK[tree.kind], Math.floor(1000 * tree.x + tree.z))
    const long = kind.tall * tree.size - (high - tree.y), { hit, slide, nx, nz } = blow, goingX = slide * nz - hit * nx, goingZ = -slide * nx - hit * nz, { a, free } = pathFor(tree, Math.atan2(goingZ, goingX), long, thick)
    const heft = GREEN * 0.42 * PI * thick * thick * long
    const parts = [], own = [stump, top, twigs, ...torn], mesh = (geometry, material, parent) => {
      const made = new THREE.InstancedMesh(geometry, material, 1)
      Object.assign(made, { castShadow: true, receiveShadow: true, frustumCulled: false })
      parent.add(made)
      parts.push(made)
      return made
    }
    const stands = new THREE.Group(), falls = new THREE.Group(), grown = turn.setFromAxisAngle(UP, tree.turn).clone(), scale = new THREE.Vector3().setScalar(tree.size)
    const shared = geometry => {
      const copy = new THREE.BufferGeometry()
      for (const [name, attribute] of Object.entries(geometry.attributes)) if (name !== 'shown') copy.setAttribute(name, attribute)
      own.push(copy)
      return copy.setIndex(geometry.index).setAttribute('shown', new THREE.InstancedBufferAttribute(new Float32Array([1]), 1))
    }
    mesh(stump, looks.wood, stands)
    mesh(torn[0], raw, stands)
    for (const one of stands.children) one.setMatrixAt(0, place.compose(axis.set(0, 0, 0), grown, scale))
    mesh(top, looks.wood, falls)
    mesh(twigs, looks.wood, falls).castShadow = false
    mesh(torn[1], raw, falls)
    if (kind.leaves) mesh(shared(kind.leaves), kind.broad ? looks.broad : looks.cypress, falls).customDepthMaterial = looks.casts[kind.broad ? 'broad' : 'cypress']
    const moss = mesh(shared(kind.moss), looks.moss, falls)
    moss.customDepthMaterial = looks.casts.moss
    for (const one of falls.children) one.setMatrixAt(0, place.compose(axis.set(0, tree.y - high, 0), grown, scale))
    land.add(stands, falls)
    tree.felled = true
    scarred.get(tree)?.removeFromParent()
    scarred.delete(tree)
    shaken.delete(tree)
    const one = {
      tree, stands, falls, moss, own, parts, long, thick, high, heft, reach: kind.reach * tree.size, x: tree.x, z: tree.z, a, lodges: free < long ? Math.asin(clamp(free / long, 0.25, 0.98)) : null,
      leans: 0.02, swings: clamp(1.6 * hit * tonnes / (tonnes + heft) / (1.5 + 0.12 * long), 0.06, 0.7), slid: 0, sinks: 0, landed: false, rests: false,
    }
    fallen.push(one)
    downed.push({ tree, stump: { high, girth: 1.15 * thick }, log: null })
    if (fallen.length > MOST) forget(fallen[0])
    landChanged()
    return one
  }

  /** what lies furthest back is let go, and leaves only its stump */
  function forget(one) {
    fallen.splice(fallen.indexOf(one), 1)
    one.falls.removeFromParent()
    one.stands.removeFromParent()
    for (const geometry of one.own) geometry.dispose()
    for (const mesh of one.parts) mesh.dispose()
    const k = downed.findIndex(({ tree }) => tree === one.tree)
    if (k >= 0) downed.splice(k, 1)
    landChanged()
  }

  const slant = (one, x, z) => {
    const c = cos(one.a), s = sin(one.a), far = 0.72 * one.long, butt = max(groundAt(x, z) + 0.8 * one.thick, level.value - 0.3 * one.thick), crown = max(groundAt(x + far * c, z + far * s) + 0.4 * one.thick, level.value - 0.5 * one.thick) + 0.30 * one.reach
    return { butt, angle: PI / 2 - Math.asin(clamp((crown - butt) / far, -0.3, 0.5)), touches: PI / 2 + Math.asin(clamp((one.high - crown) / far, -0.4, 0.4)) }
  }

  function drop(one, dt, here) {
    const { tree, long } = one, stop = one.lodges ?? slant(one, tree.x, tree.z).touches
    one.swings += (1.5 * FALLS / long * sin(one.leans) - 0.30 * one.swings * Math.abs(one.swings) * long / 14) * dt
    one.leans += one.swings * dt
    if (one.leans > PI / 3) one.moss.geometry.attributes.shown.array[0] = 0.35, one.moss.geometry.attributes.shown.needsUpdate = true
    if (one.leans < stop) return
    const slam = one.swings * long, first = !one.landed
    one.leans = stop
    one.swings = one.lodges ? -0.22 * one.swings : 0
    one.landed = true
    if (first) {
      const share = clamp(slam / 14, 0.1, 1.2), c = cos(one.a), s = sin(one.a)
      heardFall?.({ far: hypot(nearest(tree.x - here.x), nearest(tree.z - here.y)), share: share * clamp(one.heft / 1.5, 0.25, 1), splash: !one.lodges && level.value > groundAt(tree.x + 0.6 * long * c, tree.z + 0.6 * long * s) })
      for (let k = 1; k <= 7; k++) {
        const along = one.lodges ? sin(stop) * long : long * k / 7, x = here.x + nearest(tree.x - here.x) + along * c, z = here.y + nearest(tree.z - here.y) + along * s, wide = k / 7 * one.reach
        for (let n = 0; n < 9 * share; n++) shed.drop(random() < 0.35 ? 'moss' : leafOf(tree), x + wide * (random() - 0.5), one.lodges ? one.high + cos(stop) * long : level.value + 0.8 + random(), z + wide * (random() - 0.5), 3 * share * (random() - 0.5), 2.5 * share * random(), 3 * share * (random() - 0.5), 0.5 + 0.7 * random())
        if (one.lodges || groundAt(x, z) > level.value) continue
        shed.spatter(x, z, here, share * (0.3 + 0.7 * k / 7))
        ripples.plop(x, z, 1.4 + 2.2 * share, 0.10 + 0.16 * share)
      }
    }
    if (one.lodges && Math.abs(one.swings) < 0.03) one.rests = true
  }

  function lie(one, dt, here) {
    const clear = 1.9 * one.thick + 0.35, c = cos(one.a), s = sin(one.a)
    if (one.slid < clear) {
      one.sinks += FALLS * 0.7 * dt
      one.slid = min(one.slid + (0.5 + one.sinks) * dt, clear)
      if (one.slid === clear) {
        const x = here.x + nearest(one.x - here.x) + clear * c, z = here.y + nearest(one.z - here.y) + clear * s
        shed.spatter(x, z, here, 0.6)
        ripples.plop(x, z, 1.5, 0.2)
        one.x += clear * c
        one.z += clear * s
        const { angle, butt } = slant(one, one.x, one.z)
        Object.assign(one, { rests: true, butt, angle })
        downed.find(({ tree }) => tree === one.tree).log = one
        landChanged()
      }
    }
    if (!one.rests) {
      const share = one.slid / clear, { angle, butt } = slant(one, one.x + clear * c, one.z + clear * s)
      one.leans += (angle - one.leans) * (1 - Math.exp(-6 * dt))
      one.now = { x: one.x + one.slid * c, z: one.z + one.slid * s, y: lerp(one.high, butt, share * share) }
      return
    }
    const { angle, butt } = slant(one, one.x, one.z), eased = 1 - Math.exp(-2.5 * dt)
    one.leans += (angle - one.leans) * eased
    one.now = { x: one.x, z: one.z, y: lerp(one.now.y, butt, eased) }
  }

  return {
    fallen, wounds, chips, gap: false,
    onFall(heard) { heardFall = heard },
    /** Returns the kilojoules the tree took, and whether it broke. `high` is where on it she struck. */
    struck(tree, blow, { whole, tonnes, high }) {
      const breaks = breaking(tree), borne = (tree.borne ?? 0) + whole, share = whole / breaks, x = blow.here.x + blow.dx, z = blow.here.y + blow.dz
      const force = clamp(sqrt(whole / 60) / (stoutAt(tree) / 0.3), 0.02, 1.3)
      rain(tree, x, z, 0.25 * force)
      shaken.set(tree, { x: -blow.nx, z: -blow.nz, much: 0.028 * min(force, 1.2), t: 0 })
      if (borne < breaks) {
        tree.borne = (tree.borne ?? 0) + 0.45 * max(whole - 0.15 * breaks, 0)
        if (whole > SCARS_FROM) {
          chips(blow, high, 2 + 26 * min(share, 1))
          scar(tree, blow, high, min(sqrt(share), 1))
        }
        return null
      }
      chips(blow, high, 60)
      rain(tree, x, z, 0.35)
      const shears = whole > 2.5 * breaks
      fell(tree, blow, shears ? level.value - 0.06 : high, tonnes)
      this.gap = true
      return { kept: shears ? sqrt(1 - breaks / whole) : 0.12, took: breaks }
    },
    /** Everything that stands where a great hull comes down goes down with it: what is near her edges falls outwards, and what is beneath her is crushed. */
    flatten(tree, { x, z }, tonnes, edge) {
      if (tree.felled) return false
      if (edge && fallen.length < MOST) {
        const far = hypot(x, z) || 1
        rain(tree, tree.x, tree.z, 0.3)
        fell(tree, { hit: 4, slide: 0, nx: -x / far, nz: -z / far }, max(level.value, tree.y) + 0.3, tonnes)
      } else {
        rain(tree, tree.x, tree.z, 0.12)
        tree.felled = true
        scarred.get(tree)?.removeFromParent()
        scarred.delete(tree)
        landChanged()
      }
      this.gap = true
      return true
    },
    push(log, x, z, armX, armZ) {
      const c = cos(log.a), s = sin(log.a), afloat = groundAt(log.x, log.z) + log.thick < level.value ? 1 : 0.35
      log.x += x * afloat
      log.z += z * afloat
      log.a += clamp(((nearest(armX) - 0.5 * log.long * c) * z - (nearest(armZ) - 0.5 * log.long * s) * x) * 3 / (log.long * log.long), -0.02, 0.02) * afloat
    },
    update(dt, here, base) {
      const atX = v => here.x + nearest(v - here.x) - base.x, atZ = v => here.y + nearest(v - here.y) - base.y
      for (const one of fallen) {
        if (!one.landed || one.lodges && !one.rests) drop(one, dt, here)
        else if (!one.lodges) lie(one, dt, here)
        const { x, y, z } = one.now ?? { x: one.tree.x, y: one.high, z: one.tree.z }
        one.stands.position.set(atX(one.tree.x), one.tree.y, atZ(one.tree.z))
        one.falls.position.set(atX(x), y, atZ(z))
        one.falls.quaternion.setFromAxisAngle(axis.set(sin(one.a), 0, -cos(one.a)), one.leans)
      }
      for (const [tree, proxy] of scarred) {
        if (proxy.children.length) proxy.position.set(atX(tree.x), tree.y, atZ(tree.z))
        else { proxy.removeFromParent(); scarred.delete(tree) }
      }
      for (const [tree, one] of shaken) {
        one.t += dt
        const now = one.much * Math.exp(-1.1 * one.t) * sin(5.2 / sqrt(tree.size) * one.t)
        forest.lean(tree, one.t > 5 ? null : tilt.setFromAxisAngle(axis.set(one.z, 0, -one.x), now))
        if (one.t > 5) shaken.delete(tree)
      }
      shed.update(dt, base)
    },
  }
}
