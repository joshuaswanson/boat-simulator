import * as THREE from 'three'
import { blowFrom, firstWithin, heard } from './round-shot.js'
import { level } from './level.js'
import { buildings, crossings, fromBox, groundAt, stonework } from './tuebingen-land.js'

const { abs, floor, hypot, max, min, random, sign } = Math, SQUARE = 8, PARAPET = 1.0, BED = 0.3, STANDS_OFF = 2.5, FACE = 0.5, GLANCES_BELOW = 0.16
const key = (i, j) => i * 4096 + j

/** every wall and roof of the town in triangles, kept by the squares they lie over */
function surfaces() {
  const held = new Map(), u = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), EAST = new THREE.Vector3(1, 0, 0)
  for (const { foot, faces } of buildings()) for (const [roof, corners] of faces) {
    n.set(0, 0, 0)
    corners.forEach((a, k) => { const b = corners[(k + 1) % corners.length]; n.x += (a[1] - b[1]) * (a[2] + b[2]); n.y += (a[2] - b[2]) * (a[0] + b[0]); n.z += (a[0] - b[0]) * (a[1] + b[1]) })
    if (n.length() < 1e-4) continue
    n.normalize()
    if (roof && n.y < 0) n.negate()
    u.crossVectors(abs(n.y) > 0.99 ? EAST : UP, n).normalize()
    v.crossVectors(n, u)
    const flat = corners.map(([x, y, z]) => new THREE.Vector2(x * u.x + y * u.y + z * u.z, x * v.x + y * v.y + z * v.z)), normal = n.clone()
    for (const three of THREE.ShapeUtils.triangulateShape(flat, [])) {
      const [a, b, c] = three.map(k => new THREE.Vector3(...corners[k])), one = { a, b, c, normal, roof, foot }
      for (let i = floor(min(a.x, b.x, c.x) / SQUARE); i <= max(a.x, b.x, c.x) / SQUARE; i++) for (let j = floor(min(a.z, b.z, c.z) / SQUARE); j <= max(a.z, b.z, c.z) / SQUARE; j++) {
        const at = key(i, j)
        if (!held.has(at)) held.set(at, [])
        held.get(at).push(one)
      }
    }
  }
  return held
}

/** What shot does to the town: it goes through walls and roofs, chips stone, splinters trees, sinks punts and throws up earth. */
export function createGunnery({ ruins, punts, trees, holes, clods, sound, pressedAt }) {
  let held = null
  const ray = new THREE.Ray(), met = new THREE.Vector3(), way = new THREE.Vector3(), out = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)

  /** the first wall or roof from `from` along `way`, no further than `far`; from within when `leaving` */
  function wallAlong(from, way, far, leaving = false) {
    held ??= surfaces()
    let best = null
    const seen = new Set()
    ray.set(from, way)
    for (let at = 0; ; at = min(at + 0.5 * SQUARE, far)) {
      for (const one of held.get(key(floor((from.x + at * way.x) / SQUARE), floor((from.z + at * way.z) / SQUARE))) ?? []) {
        if (seen.has(one)) continue
        seen.add(one)
        if (one.normal.dot(way) > 0 !== leaving || !ray.intersectTriangle(one.a, one.b, one.c, false, met)) continue
        const off = met.distanceTo(from)
        if (off <= far && (!best || off < best.far) && !gone(met)) best = { ...one, far: off, at: met.clone() }
      }
      if (at >= far) return best
    }
  }
  const gone = ({ x, y, z }) => { const left = pressedAt(x, z); return left > 0 && left < y }
  /** how much room there is behind a wall before the next one */
  const roomBehind = (at, way, most) => max((wallAlong(at, way, most, true)?.far ?? most) - 0.15, 0.5)

  function inBridge(x, y, z) {
    return crossings.find(({ x: bx, z: bz, c, s, total, wide, deck, under, feet }) => {
      const along = ((x - bx) * c + (z - bz) * s) / total, aside = abs((z - bz) * c - (x - bx) * s)
      if (along < 0 || along > 1 || aside > wide / 2 + 0.4) return false
      const top = deck(along)
      return aside < wide / 2 && y > under(along) && y < (aside > wide / 2 - 0.35 ? top + PARAPET : top) || y < top && feet.some(box => fromBox(box, x, z) < 0)
    })
  }
  /** the face of the river wall that a shot going into the bank has met, whose drawn face may stand a little off the bank itself */
  function quayAlong(from, aim, far, loose) {
    for (const line of stonework.walls) for (let k = 1; k < line.length; k++) {
      const [[ax, az0], [bx, bz0, , top]] = [line[k - 1], line[k]], az = az0 + FACE, bz = bz0 + FACE, ex = bx - ax, ez = bz - az, across = aim.x * ez - aim.z * ex
      if (abs(across) < 1e-6) continue
      const t = ((ax - from.x) * ez - (az - from.z) * ex) / across, u = ((ax - from.x) * aim.z - (az - from.z) * aim.x) / across
      if (u < 0 || u > 1 || t < -loose || t > far + loose || from.y + t * aim.y > top + 0.4) continue
      const long = hypot(ex, ez), normal = new THREE.Vector3(ez / long, 0, -ex / long)
      if (normal.dot(aim) > 0) normal.negate()
      return { at: from.clone().addScaledVector(aim, t), normal }
    }
    return null
  }
  function trunkAlong(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, long = dx * dx + dz * dz
    let best = null
    for (const tree of trees.standing) {
      if (tree.down || abs(tree.x - from.x) > 8 || abs(tree.z - from.z) > 8) continue
      const t = min(max(((tree.x - from.x) * dx + (tree.z - from.z) * dz) / long, 0), 1), y = from.y + (to.y - from.y) * t
      if (y > tree.y + 0.6 * tree.tall || hypot(from.x + t * dx - tree.x, from.z + t * dz - tree.z) > tree.stout + 0.12) continue
      if (!best || t < best.t) best = { t, tree, at: new THREE.Vector3(tree.x, y, tree.z) }
    }
    return best
  }

  function throughWall({ at, normal, roof, foot }, speed, here, big) {
    const r = big ? 2.1 : 0.34 + 0.16 * random(), { x: nx, y: ny, z: nz } = normal, blow = blowFrom(speed, at, normal, here, big ? 16 : 9)
    if (roof) holes.breach({ ...at, nx, ny, nz, r: 1.15 * r, roof })
    else {
      const inward = out.copy(normal).negate(), inside = at.clone().addScaledVector(inward, 0.7), y = max(at.y, foot + 1.1 * r)
      holes.breach({ x: at.x, y, z: at.z, nx, ny: 0, nz, r, foot, deep: 0.7 + roomBehind(inside, inward, 4), wide: min(roomBehind(inside, way.set(nz, 0, -nx), 4), roomBehind(inside, way.set(-nz, 0, nx), 4)) })
    }
    ruins.burst({ x: at.x, y: at.y, z: at.z, nx, nz, r }, { ...blow, volume: big ? 9 : 0.45 }, true)
    heard(sound, at, here, big ? 1 : 0.55)
    return { at, kept: 0 }
  }
  function offStone(at, normal, speed, here, big) {
    const r = big ? 1.5 : 0.36 + 0.16 * random(), { x: nx, y: ny, z: nz } = normal
    holes.breach({ ...at, nx, ny, nz, r, chipped: true })
    ruins.burst({ x: at.x, y: at.y, z: at.z, nx, nz, r: 0.7 * r }, { ...blowFrom(speed, at, normal, here, big ? 14 : 8), volume: big ? 4 : 0.14 }, false)
    heard(sound, at, here, 0.5)
    return { at, kept: 0.12, glances: normal }
  }
  function intoEarth(at, speed, here, big) {
    const steep = -speed.y / speed.length(), glances = steep < GLANCES_BELOW && !big
    way.copy(speed).normalize().multiplyScalar(0.45).addScaledVector(up, 0.8)
    clods.throwUp(at, way, { many: big ? 90 : 34, pace: big ? 20 : 11, wide: big ? 1.6 : 0.35 })
    heard(sound, at, here, 0.16)
    return { at, kept: glances ? 0.45 : 0, glances: glances ? up : undefined }
  }

  return {
    meets(from, to, speed, { here, big }) {
      const far = from.distanceTo(to)
      if (far < 1e-4) return null
      const aim = way.subVectors(to, from).divideScalar(far).clone(), blows = []
      const wall = wallAlong(from, aim, far)
      if (wall) blows.push([wall.far, () => throughWall(wall, speed, here, big)])
      const trunk = trunkAlong(from, to)
      if (trunk) blows.push([trunk.t * far, () => {
        const { at, tree } = trunk, blow = blowFrom(speed, at, aim.clone().negate(), here, 12)
        for (let k = 0; k < 26; k++) ruins.throwOut(ruins.STICK, at.x, at.y + 0.5 * (random() - 0.5), at.z, blow.hit * aim.x * random() + 5 * (random() - 0.5), 4 * random(), blow.hit * aim.z * random() + 5 * (random() - 0.5))
        trees.struck(tree, aim)
        heard(sound, at, here, 0.5)
        return { at: at.addScaledVector(aim, tree.stout), kept: 0.7 }
      }])
      const stone = new THREE.Vector3(), bridged = firstWithin(from, to, inBridge, stone)
      if (bridged !== null) blows.push([bridged * far, () => {
        const ahead = stone.clone().addScaledVector(aim, 0.3), { c, s, x, z } = inBridge(ahead.x, ahead.y, ahead.z) ?? inBridge(to.x, to.y, to.z) ?? crossings[0], aside = sign((stone.z - z) * c - (stone.x - x) * s)
        return offStone(stone, new THREE.Vector3(-s * aside, 0, c * aside), speed, here, big)
      }])
      const quay = quayAlong(from, aim, far, 0)
      if (quay) blows.push([quay.at.distanceTo(from), () => offStone(quay.at, quay.normal, speed, here, big)])
      const soil = new THREE.Vector3(), grounded = firstWithin(from, to, (x, y, z) => y < groundAt(x, z) && groundAt(x, z) > level.value - BED, soil)
      if (grounded !== null) blows.push([grounded * far, () => {
        const quay = quayAlong(from, aim, far, STANDS_OFF)
        return quay ? offStone(quay.at, quay.normal, speed, here, big) : intoEarth(soil, speed, here, big)
      }])
      if (min(from.y, to.y) < level.value + 0.7) for (const punt of punts.punts) {
        const box = [punt.x + punt.off * punt.outX, punt.z + punt.off * punt.outZ, Math.cos(punt.heading), -Math.sin(punt.heading), 4.3, 0.72]
        if (punt.gone || punt.fills || hypot(box[0] - from.x, box[1] - from.z) > far + 5) continue
        const at = new THREE.Vector3(), t = firstWithin(from, to, (x, y, z) => y < level.value + 0.5 && fromBox(box, x, z) < 0, at)
        if (t !== null) blows.push([t * far, () => {
          punts.hole(punt)
          for (let k = 0; k < 22; k++) ruins.throwOut(ruins.STICK, at.x, at.y + 0.1, at.z, 9 * aim.x * random() + 4 * (random() - 0.5), 2 + 4 * random(), 9 * aim.z * random() + 4 * (random() - 0.5))
          heard(sound, at, here, 0.45)
          return { at, kept: 0.6 }
        }])
      }
      if (!blows.length) return null
      return blows.sort((a, b) => a[0] - b[0])[0][1]()
    },
    update: clods.update,
  }
}
