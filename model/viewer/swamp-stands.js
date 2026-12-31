import * as THREE from 'three'
import { UNREFLECTED } from './ripples.js'

const UP = new THREE.Vector3(0, 1, 0), MARGIN = 0.14, TURNED = 0.06
const place = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), corner = new THREE.Vector3()

/** the wedge of land the camera looks over, seen from above */
export function createOutlook() {
  let heading = Infinity, half = 0
  const outlook = {
    x: 0, z: 0, ahead: 0, half: Math.PI,
    /** true once the camera has turned far enough for other things to come into view */
    turned(camera) {
      camera.getWorldDirection(at)
      const ahead = Math.atan2(at.z, at.x)
      let wide = 0
      for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) {
        corner.set(x, y, 0.5).unproject(camera).sub(camera.position)
        const off = Math.atan2(corner.z, corner.x) - ahead
        wide = Math.max(wide, corner.x * at.x + corner.z * at.z <= 0 ? Math.PI : Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))
      }
      const off = Math.atan2(Math.sin(ahead - heading), Math.cos(ahead - heading))
      if (Math.abs(off) + Math.abs(wide - half) < TURNED) return false
      Object.assign(outlook, { ahead, half: wide + MARGIN })
      heading = ahead
      half = wide
      return true
    },
    holds(x, z, round) {
      const dx = x - outlook.x, dz = z - outlook.z, far = Math.hypot(dx, dz)
      if (far < round + 3 || outlook.half >= Math.PI) return true
      const off = Math.atan2(dz, dx) - outlook.ahead
      return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < outlook.half + Math.asin(Math.min((round + 2) / far, 1))
    },
  }
  return outlook
}

/** Everything of one sort that stands within reach, drawn from a few shapes: what is in view first, then what only throws a shadow into it. With `shades`, the height and width of each shape, those that throw shadows are looked for on their own, however far off they stand. */
export function stand(land, shapes, near, reach, most, { shadow = true, mirrored = true, fades = true, from = 0, round = 2, fine = 0, shades = null, lies = item => item.y } = {}) {
  const sorts = shapes.map(parts => {
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(16 * most), 16), shown = fine ? new THREE.InstancedBufferAttribute(new Float32Array(most).fill(1), 1) : null, sort = { matrices, shown, seen: 0, close: 0, cast: 0, list: [] }
    sort.meshes = parts.map(({ geometry, material, depth, range, shade, twigs }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, 1)
      mesh.instanceMatrix = matrices
      Object.assign(mesh, { castShadow: shadow && !twigs && !shades, receiveShadow: true, frustumCulled: false, count: 0 })
      if (shown) geometry.setAttribute('shown', shown)
      if (depth) mesh.customDepthMaterial = depth
      if (!mirrored || twigs) mesh.layers.set(UNREFLECTED)
      const draws = (count, [first, many]) => {
        mesh.count = count
        geometry.setDrawRange(first, many)
      }
      const all = range ?? [0, Infinity]
      mesh.onBeforeRender = () => draws(twigs ? sort.close : sort.seen, all)
      mesh.onBeforeShadow = () => draws(sort.cast, shade ?? all)
      land.add(mesh)
      return mesh
    })
    if (shades) {
      sort.throwing = new THREE.InstancedBufferAttribute(new Float32Array(16 * most), 16)
      sort.casters = parts.filter(({ twigs }) => !twigs).map(({ geometry, material, depth, range, shade }) => {
        const mesh = new THREE.InstancedMesh(geometry, material, 1), [first, many] = shade ?? range ?? [0, Infinity]
        mesh.instanceMatrix = sort.throwing
        Object.assign(mesh, { castShadow: true, frustumCulled: false, count: 0 })
        if (depth) mesh.customDepthMaterial = depth
        mesh.onBeforeRender = () => { mesh.count = 0 }
        mesh.onBeforeShadow = () => {
          mesh.count = sort.thrown
          geometry.setDrawRange(first, many)
        }
        land.add(mesh)
        return mesh
      })
    }
    return sort
  })
  const throwShadows = (shade, baseX, baseZ) => {
    for (const sort of sorts) sort.thrown = 0
    near(shade.middle.x, shade.middle.y, shade.reach, (item, dx, dz) => {
      const sort = sorts[item.kind], { tall, wide } = shades[item.kind]
      if (sort.thrown === most || !shade.reaches(dx, dz, tall * item.size + item.y, wide * item.size)) return
      place.compose(at.set(shade.middle.x + dx - baseX, item.y, shade.middle.y + dz - baseZ), turn.setFromAxisAngle(UP, item.turn), size.setScalar(item.size)).toArray(sort.throwing.array, 16 * sort.thrown++)
    })
    for (const { throwing, thrown, casters } of sorts) {
      throwing.clearUpdateRanges()
      throwing.addUpdateRange(0, 16 * thrown)
      throwing.needsUpdate = true
      for (const mesh of casters) mesh.visible = thrown > 0
    }
  }
  const seen = [], unseen = [], facing = ({ turn: a, lean }) => {
    turn.setFromAxisAngle(UP, a)
    return lean ? turn.premultiply(lean) : turn
  }
  return {
    sorts,
    /** tilts one of them for a moment, or with nothing sets it upright */
    lean(item, lean) {
      item.lean = lean
      const { list, matrices, cast } = sorts[item.kind]
      for (const one of list) if (one.item === item && one.slot < cast) {
        place.compose(at.set(one.x, lies(item), one.z), facing(item), size.setScalar(one.grown)).toArray(matrices.array, 16 * one.slot)
        matrices.addUpdateRange(16 * one.slot, 16)
        matrices.needsUpdate = true
      }
    },
    settle(x, z, baseX, baseZ, beyond) {
      for (const sort of sorts) sort.list.length = 0
      near(x, z, reach + beyond, (item, dx, dz, far) => {
        const sort = sorts[item.kind]
        if (!sort || far < from) return
        const grown = item.size * (fades ? 1 - THREE.MathUtils.smoothstep(far, reach * 0.82, reach) : 1)
        sort.list.push({ item, x: x + dx - baseX, z: z + dz - baseZ, grown: Math.max(grown, 1e-3) })
      })
    },
    arrange(outlook, shade, baseX, baseZ) {
      if (shades) throwShadows(shade, baseX, baseZ)
      for (const sort of sorts) {
        seen.length = unseen.length = 0
        for (const one of sort.list) {
          one.far = Math.hypot(one.x - outlook.x, one.z - outlook.z)
          one.slot = Infinity
          if (outlook.holds(one.x, one.z, round * one.grown)) seen.push(one)
          else if (shadow && !shades && shade.reaches(one.x + baseX - shade.middle.x, one.z + baseZ - shade.middle.y, 3, 2)) unseen.push(one)
        }
        if (fine || seen.length > most) seen.sort((a, b) => a.far - b.far)
        sort.seen = Math.min(seen.length, most)
        sort.close = seen.findIndex(one => one.far > fine)
        if (sort.close < 0) sort.close = sort.seen
        sort.cast = Math.min(seen.length + unseen.length, most)
        for (let k = 0; k < sort.cast; k++) {
          const one = k < seen.length ? seen[k] : unseen[k - seen.length]
          one.slot = k
          place.compose(at.set(one.x, lies(one.item), one.z), facing(one.item), size.setScalar(one.grown)).toArray(sort.matrices.array, 16 * k)
          if (sort.shown) sort.shown.array[k] = one.item.shown ?? 1
        }
        for (const mark of [sort.matrices, sort.shown]) if (mark) {
          mark.clearUpdateRanges()
          mark.addUpdateRange(0, sort.cast * mark.itemSize)
          mark.needsUpdate = true
        }
        const { cast } = sort
        for (const mesh of sort.meshes) mesh.visible = cast > 0
      }
    },
  }
}

/** trees that stand between the camera and the boat melt away while they do */
export function createClearing(sorts, kinds) {
  const SAMPLES = 8, FADES_IN = 0.4
  const blocks = (one, tree, eye, water, seat, spread, slack) => {
    const long = Math.hypot(eye.x, eye.z), s = one.grown, px = one.x - seat.x, pz = one.z - seat.z, trunk = tree.thick * s * 1.4
    for (let k = 0; k < SAMPLES; k++) {
      const u = 0.01 + 0.94 * k / (SAMPLES - 1), x = eye.x * (1 - u), z = eye.z * (1 - u), y = eye.y * (1 - u) + 0.6 * u + water - one.item.y, across = Math.hypot(px - x, pz - z)
      if (y > tree.crown * tree.tall * s - 2.6 && y < tree.tall * s + 0.5 && across < tree.reach * s * 1.05 * slack + spread * u) return true
    }
    if (long < 0.5) return false
    const u = 1 - (px * eye.x + pz * eye.z) / (long * long), off = Math.abs(px * eye.z - pz * eye.x) / long
    return u > -0.02 && u < 1 - (trunk + 0.4) / long && off < (trunk + spread * u) * slack
  }
  return (dt, eye, water, seat, spread, on) => {
    const reach = Math.hypot(eye.x, eye.z) + 7
    sorts.forEach((sort, k) => {
      let changed = false
      for (const one of sort.list) {
        const { item } = one, was = item.shown ?? 1, near = Math.hypot(one.x - seat.x, one.z - seat.z) < reach, wanted = on && near && blocks(one, kinds[k], eye, water, seat, spread, was < 1 ? 1.15 : 1) ? 0 : 1
        if (was === wanted) continue
        item.shown = THREE.MathUtils.clamp(was + Math.sign(wanted - was) * dt / FADES_IN, 0, 1)
        if (one.slot < sort.cast) sort.shown.array[one.slot] = item.shown
        changed = true
      }
      if (changed) sort.shown.needsUpdate = true
    })
  }
}
