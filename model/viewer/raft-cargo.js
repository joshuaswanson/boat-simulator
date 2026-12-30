import * as THREE from 'three'
import { createRope } from './raft-rope.js'
import { seenHeight, weather, WIND } from './sea.js'

const { clamp } = THREE.MathUtils
const STEP = 1 / 120, G = 9.81
const TUFTS = 9
const LIP = { side: 1.17, aft: -1.52, height: 0.09, climb: 0.62, leap: 0.85 }
const EDGE = { side: 1.48, aft: -2.0, fore: 2.0 }
const POSTS = [{ x: 1.22, z: 0, r: 0.06 }, { x: 0.76, z: 1.32, r: 0.08 }, { x: -0.92, z: 1.36, r: 0.07 }, { x: -0.92, z: -1.36, r: 0.07 }]
const KINDS = {
  crate: { x: 0.62, z: -0.42, size: 0.26, grips: 0.52, slides: 0.38, sail: 0.004, weight: 5 },
  coconuts: { x: 0.47, z: 0.60, size: 0.24, grips: 0.27, slides: 0.12, sail: 0.003, weight: 6, rolls: 0.19 },
  coil: { x: -0.53, z: -0.72, size: 0.18, grips: 0.58, slides: 0.44, sail: 0.002, weight: 3, uncoils: 0.10 },
  bowl: { x: -0.72, z: -0.28, size: 0.07, grips: 0.34, slides: 0.22, sail: 0.012, weight: 0.4 },
  otherBowl: { x: -1.12, z: 0.62, size: 0.07, grips: 0.36, slides: 0.24, sail: 0.012, weight: 0.4 },
}
const BEDDING = { size: 0.08, grips: 0.70, slides: 0.45, sail: 0.012, weight: 0.15, loose: true }
export const LOOSE = new Set(['board', 'cord', 'husk', 'shell', 'leaf'])

export function pieces({ geometry }, joins = () => true) {
  const { rest } = geometry.attributes, { array: corners } = geometry.index, parent = Int32Array.from({ length: rest.count }, (_, i) => i), welded = new Map()
  const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  for (let i = 0; i < rest.count; i++) {
    if (!joins(rest.getX(i), rest.getY(i), rest.getZ(i))) continue
    const key = [rest.getX(i), rest.getY(i), rest.getZ(i)].map(v => Math.round(v * 2000)).join()
    if (welded.has(key)) parent[root(i)] = root(welded.get(key))
    else welded.set(key, i)
  }
  for (let i = 0; i < corners.length; i += 3) for (const k of [1, 2]) parent[root(corners[i + k])] = root(corners[i])
  const found = new Map()
  for (let i = 0; i < corners.length; i += 3) {
    const own = root(corners[i])
    if (!found.has(own)) found.set(own, { corners: [], x: 0, z: 0 })
    const piece = found.get(own)
    for (let k = 0; k < 3; k++) {
      piece.corners.push(corners[i + k])
      piece.x += rest.getX(corners[i + k])
      piece.z += rest.getZ(corners[i + k])
    }
  }
  return [...found.values()].map(({ corners, x, z }) => ({ corners, x: x / corners.length, z: z / corners.length }))
}

const nearest = (piece, among) => among.reduce((best, item) => Math.hypot(piece.x - item.x, piece.z - item.z) < Math.hypot(piece.x - best.x, piece.z - best.z) ? item : best)

export function createCargo(parts, root, parent, ship, wreckage, splash) {
  const items = Object.values(KINDS).map(kind => ({ ...kind, meshes: new Map() }))
  const straw = Array.from({ length: TUFTS }, (_, i) => ({ ...BEDDING, x: 0.02 + 0.34 * ((i % 3) - 1), z: -0.12 + 0.26 * (Math.floor(i / 3) - 1), meshes: new Map() }))
  for (const part of parts) {
    const among = part.material.name === 'leaf' ? straw : items
    for (const piece of pieces(part)) {
      const { meshes } = nearest(piece, among)
      meshes.set(part, [...meshes.get(part) ?? [], piece.corners])
    }
  }
  const cargo = [...items, ...straw].filter(({ meshes }) => meshes.size).map(item => {
    const group = new THREE.Group(), points = [], box = new THREE.Box3(), at = new THREE.Vector3()
    for (const [part, lists] of item.meshes) for (const corner of lists.flat()) box.expandByPoint(at.fromBufferAttribute(part.geometry.attributes.rest, corner))
    const home = box.getCenter(new THREE.Vector3())
    group.position.copy(home)
    parent.add(group)
    group.updateMatrixWorld(true)
    for (const [part, lists] of item.meshes) {
      const geometry = new THREE.BufferGeometry(), corners = lists.flat(), mesh = new THREE.Mesh(geometry, part.material)
      Object.assign(geometry.attributes, part.geometry.attributes)
      geometry.setIndex(corners)
      Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
      part.updateWorldMatrix(true, false)
      mesh.applyMatrix4(part.matrixWorld)
      parent.add(mesh)
      group.attach(mesh)
      for (let i = 0; i < corners.length; i += Math.max(1, Math.floor(corners.length / 240))) points.push(at.fromBufferAttribute(part.geometry.attributes.rest, corners[i]).clone().sub(home))
    }
    const deep = -Math.min(...points.map(({ y }) => y))
    return { ...item, group, parent, home, points, deep, floor: home.y - deep, flat: new THREE.Vector3(0, 1, 0), at: new THREE.Vector3(), going: new THREE.Vector3(), spin: 0, was: new THREE.Vector3(), felt: new THREE.Vector3(), dragged: 0, leaving: new THREE.Vector3() }
  })
  for (const part of parts) part.removeFromParent()
  const coil = cargo.find(({ uncoils }) => uncoils), [[cord, turns]] = coil.meshes, { rest, uv1 } = cord.geometry.attributes
  const top = turns.flat().reduce((best, corner) => rest.getY(corner) > rest.getY(best) ? corner : best)
  const rope = createRope(root, ship, cord.material, { floor: coil.floor, lit: [uv1.getX(top), uv1.getY(top)], points: 84, link: 0.11, thick: 0.0125 })

  function restow() {
    rope.stow()
    for (const item of cargo) {
      item.at.copy(item.home).setY(0)
      item.going.set(0, 0, 0)
      item.group.position.copy(item.home)
      item.group.quaternion.identity()
      item.group.visible = true
      Object.assign(item, { adrift: false, sliding: false, spin: 0, settled: false })
    }
  }

  const lowest = ({ points, group }) => points.reduce((least, p) => Math.min(least, CORNER.copy(p).applyQuaternion(group.quaternion).y), 0)

  function feel(item, dt) {
    const { at, was, sail } = item
    ARM.set(at.x, item.floor + at.y, at.z).applyQuaternion(ship.turn)
    SPEED.crossVectors(ship.spin, ARM).add(ship.motion)
    if (!item.settled) was.copy(SPEED)
    item.settled = true
    FELT.copy(was).sub(SPEED).divideScalar(dt).clampLength(0, 30)
    was.copy(SPEED)
    FELT.y -= G
    const wind = weather.wind * (1 + 0.5 * ship.gust)
    FELT.x += WIND.x * wind * wind * sail * 0.5
    FELT.z += WIND.y * wind * wind * sail * 0.5
    const sea = seenHeight(ARM.x, ARM.z), under = clamp((sea - ship.group.position.y - ARM.y) / 0.16, 0, 1)
    BACK.copy(ship.turn).invert()
    FELT.applyQuaternion(BACK)
    item.dragged = (item.loose ? 7 : 2.6) * under
    if (under) {
      STREAM.copy(ship.flow).sub(SPEED).applyQuaternion(BACK)
      FELT.x += STREAM.x * item.dragged
      FELT.z += STREAM.z * item.dragged
      FELT.y += G * 0.8 * under
    }
    item.felt.copy(FELT)
  }

  function pushed(item, dt) {
    const { at, going, sliding, grips, slides, rolls } = item
    FELT.copy(item.felt)
    FELT.x -= going.x * item.dragged
    FELT.z -= going.z * item.dragged
    const pressed = Math.max(-FELT.y, 0), across = Math.hypot(FELT.x, FELT.z), resting = at.y <= 0.002
    if (resting && !sliding && across < grips * pressed) return
    item.sliding = true
    going.x += FELT.x * dt
    going.z += FELT.z * dt
    going.y += FELT.y * dt
    const pace = Math.hypot(going.x, going.z)
    if (resting && pace) {
      const kept = Math.max(pace - slides * pressed * dt, 0) / pace
      going.x *= kept
      going.z *= kept
      if (pace * kept < 0.02 && across < grips * pressed) item.sliding = false
    }
    at.addScaledVector(going, dt)
    if (rolls || !resting) {
      const way = Math.hypot(going.x, going.z)
      if (way > 1e-4) item.group.quaternion.premultiply(TURN.setFromAxisAngle(AXIS.set(going.z / way, 0, -going.x / way), way * dt / (rolls ?? 0.32)))
    } else item.group.quaternion.premultiply(TURN.setFromAxisAngle(AXIS.set(0, 1, 0), item.spin * dt))
    item.spin *= Math.exp(-2.5 * dt)
  }

  function kerbed(item) {
    const { at, going, size } = item, low = at.y < LIP.height
    if (!low) return
    const pressed = Math.max(-FELT.y, 0.1)
    for (const [axis, sign, limit] of [['z', 1, LIP.side - size], ['z', -1, LIP.side - size], ['x', -1, -LIP.aft - size]]) {
      const past = at[axis] * sign - limit
      if (past <= 0 || past > 0.12) continue
      if (going[axis] * sign > LIP.leap || FELT[axis] * sign > LIP.climb * pressed) {
        going.y = Math.max(going.y, 1.35)
        going[axis] = sign * Math.max(going[axis] * sign, 0.75)
      } else {
        at[axis] = sign * limit
        if (going[axis] * sign > 0) going[axis] *= -0.22
      }
    }
  }

  function bumped(item, others) {
    const { at, going, size } = item
    for (const { x, z, r } of POSTS) {
      const dx = at.x - x, dz = at.z - z, gap = Math.hypot(dx, dz), least = r + size
      if (gap >= least || !gap) continue
      const nx = dx / gap, nz = dz / gap, into = going.x * nx + going.z * nz
      at.x = x + nx * least
      at.z = z + nz * least
      if (into < 0) {
        going.x -= 1.25 * into * nx
        going.z -= 1.25 * into * nz
        item.spin += 2.5 * into * (going.x * nz - going.z * nx)
      }
    }
    if (item.loose) return
    for (const other of others) {
      if (other === item || other.adrift || other.loose) continue
      const dx = at.x - other.at.x, dz = at.z - other.at.z, gap = Math.hypot(dx, dz), least = size + other.size
      if (gap >= least || !gap) continue
      const nx = dx / gap, nz = dz / gap, share = other.weight / (item.weight + other.weight), into = (going.x - other.going.x) * nx + (going.z - other.going.z) * nz
      at.x += nx * (least - gap) * share
      at.z += nz * (least - gap) * share
      other.at.x -= nx * (least - gap) * (1 - share)
      other.at.z -= nz * (least - gap) * (1 - share)
      if (into >= 0) continue
      going.x -= 1.2 * into * share * nx
      going.z -= 1.2 * into * share * nz
      other.going.x += 1.2 * into * (1 - share) * nx
      other.going.z += 1.2 * into * (1 - share) * nz
      other.sliding = true
    }
  }

  function overboard(item) {
    item.adrift = true
    item.leaving.copy(item.going).applyQuaternion(ship.turn).add(item.was)
    wreckage.release(item)
    if (!item.loose) splash(clamp(0.05 * item.weight, 0.04, 0.3), Math.sign(item.at.z) * 0.5)
  }

  function advance(dt) {
    for (const item of cargo) {
      if (item.adrift) continue
      pushed(item, dt)
      if (!item.sliding) continue
      if (item.uncoils && Math.hypot(item.at.x - item.home.x, item.at.z - item.home.z) > item.uncoils) {
        item.adrift = true
        item.group.position.set(item.at.x, item.floor + item.at.y - lowest(item), item.at.z)
        item.group.updateWorldMatrix(true, false)
        rope.loosen(item)
        item.group.visible = false
        continue
      }
      const { at, going } = item, aboard = Math.abs(at.z) < EDGE.side && at.x > EDGE.aft && at.x < EDGE.fore
      if (aboard) {
        kerbed(item)
        if (at.y < 0 && at.y > -0.12) {
          at.y = 0
          if (going.y < 0) going.y *= going.y < -0.8 ? -0.25 : 0
        }
        bumped(item, cargo)
      } else if (at.y < -0.22 || Math.abs(at.z) > EDGE.side + 0.35 || at.x > EDGE.fore + 0.35 || at.x < EDGE.aft - 0.35) overboard(item)
    }
  }

  function fendOff() {
    for (const { holder, velocity } of wreckage.adrift) {
      ship.group.worldToLocal(CORNER.copy(holder.position))
      const side = 1.75 - Math.abs(CORNER.z), end = 2.75 - Math.abs(CORNER.x)
      if (side <= 0 || end <= 0 || CORNER.y > 0.55) continue
      AXIS.set(side > end ? Math.sign(CORNER.x) * end : 0, 0, side > end ? 0 : Math.sign(CORNER.z || 1) * side).applyQuaternion(ship.turn).setY(0)
      holder.position.addScaledVector(AXIS, 0.12)
      velocity.addScaledVector(AXIS, 0.25)
    }
  }

  restow()
  return {
    items: cargo, rope, restow,
    update(dt) {
      for (const item of cargo) if (!item.adrift) feel(item, Math.max(dt, 1e-3))
      const n = Math.max(1, Math.ceil(dt / STEP))
      for (let i = 0; i < n; i++) advance(dt / n)
      for (const item of cargo) if (!item.adrift && item.sliding) item.group.position.set(item.at.x, item.floor + item.at.y - lowest(item), item.at.z)
      fendOff()
      rope.update(dt)
    },
  }
}
const FELT = new THREE.Vector3(), ARM = new THREE.Vector3(), SPEED = new THREE.Vector3(), STREAM = new THREE.Vector3(), CORNER = new THREE.Vector3(), AXIS = new THREE.Vector3()
const BACK = new THREE.Quaternion(), TURN = new THREE.Quaternion()
