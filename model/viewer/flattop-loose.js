import * as THREE from 'three'
import { DECK, GALLERY, HALF, ISLAND, edge } from './flattop-plan.js'

const { clamp } = THREE.MathUtils, { hypot, cos, sin, min, max, abs } = Math, G = 9.81, STEP = 1 / 90, LASHED = 'phalanx', DRAGS = 0.13, GRIPS = 0.45, ROUNDS = 5, FLOATS = 0.35, ROOM_BELOW = 5, JOLT = 7, PUSHED_OUT = 1.6, touching = []
/** how a house stops what falls into it: slower than BREAKS_ABOVE it holds, faster it gives way, a storey's depth at a time */
const BREAKS_ABOVE = 1.8, HELD_BACK = 21, LIGHT_HELD_BACK = 48, PRESSED_EVERY = 0.07, WEDGED = 0.8
/** how wide and how deep it is from nose to tail, as shares of its half breadth and half height */
const OUTLINE = [[1, 0.06, 0.15], [0.7, 0.18, 0.55], [0.3, 0.24, 0.95], [0.05, 0.62, 0.95], [-0.45, 0.62, 0.9], [-0.7, 0.45, 0.7], [-1, 0.35, 0.3]]
const UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3(), arm = new THREE.Vector3(), down = new THREE.Vector3(), ship = new THREE.Vector3(), inner = new THREE.Vector3(), spin = new THREE.Quaternion(), ashore = new THREE.Quaternion(), fromAshore = new THREE.Quaternion(), back = new THREE.Quaternion(), flow = new THREE.Vector2()
const toLand = new THREE.Matrix4(), toShip = new THREE.Matrix4(), moved = new THREE.Matrix4(), turned = new THREE.Matrix3(), box = new THREE.Box3()

const nearestOn = (px, pz, ax, az, bx, bz) => { const ux = bx - ax, uz = bz - az, long = ux * ux + uz * uz; return long ? clamp(((px - ax) * ux + (pz - az) * uz) / long, 0, 1) : 0 }

/** the aircraft and gear on a carrier's deck, which break their lashings and slide off her when she lies over */
export function createLoose(fleet, marks) {
  const printed = { position: marks.attributes.position, normal: marks.attributes.normal }, asPrinted = { position: printed.position.array.slice(), normal: printed.normal.array.slice() }
  const bodies = []
  fleet.parked.forEach(({ name, craft, levels, prints }, k) => {
    const last = bodies.at(-1), { geometry, matrix } = levels[0]
    if (name === LASHED) return
    const own = { craft, prints, began: craft.matrix.clone(), at: craft.position.clone(), yaw: craft.rotation.y }
    if (last && last.own[0].at.distanceTo(own.at) < 0.01) { last.own.push(own); return }
    geometry.computeBoundingBox()
    box.copy(geometry.boundingBox).applyMatrix4(matrix)
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), middle = box.getCenter(new THREE.Vector3()), alongX = half.x >= half.z, round = 0.8 * min(half.x, half.z), reach = max(half.x, half.z) - round
    const { x, y, z } = half
    bodies.push({
      own: [own], half, middle, alongX, round, reach, below: own.at.y < DECK - 1, holds: 0.19 + 0.17 * abs(sin(12.9898 * (k + 1)) * 43758.5453 % 1),
      eases: new THREE.Vector3(3 / (y * y + z * z), 3 / (x * x + z * z), 3 / (x * x + y * y)),
      points: [[1, -0.1, 0], [-1, 0.1, 0], [0, 0, 1], [0, 0, -1], [0.55, -1, 0], [-0.3, -1, 0.3], [-0.3, -1, -0.3], [-0.75, 1, 0.2], [-0.75, 1, -0.2], [0.35, 0.55, 0]].map(([a, b, c]) => new THREE.Vector3(a * x, b * y, c * z)),
      rings: OUTLINE.map(([along, wide, deep]) => Array.from({ length: 10 }, (_, k) => { const a = 2 * Math.PI * k / 10; return new THREE.Vector3(along * x, deep * y * sin(a) - 0.1 * y, wide * z * cos(a)) })), light: x < 3, pressedFor: 0,
      x: 0, z: 0, yaw: 0, vx: 0, vz: 0, whirls: 0, loose: false, free: false, at: new THREE.Vector3(), turn: new THREE.Quaternion(), going: new THREE.Vector3(), turning: new THREE.Vector3(), still: 0, landed: false, wet: false,
    })
  })
  for (const body of bodies) Object.assign(body, { x0: body.own[0].at.x, z0: body.own[0].at.z, yaw0: body.own[0].yaw, y: body.own[0].at.y })
  const ends = (body, side) => { const a = body.yaw + (body.alongX ? 0 : Math.PI / 2); return [body.x + side * body.reach * cos(a) + middleX(body), body.z - side * body.reach * sin(a) + middleZ(body)] }
  const middleX = body => body.middle.x * cos(body.yaw) + body.middle.z * sin(body.yaw), middleZ = body => body.middle.z * cos(body.yaw) - body.middle.x * sin(body.yaw)
  /** how far apart two of them are, and which way, as they lie on the deck */
  function between(a, b) {
    const [ax, az] = ends(a, -1), [bx, bz] = ends(a, 1), [cx, cz] = ends(b, -1), [dx, dz] = ends(b, 1)
    let best = Infinity, out = null
    for (const [px, pz, k, ox, oz, qx, qz, way] of [[ax, az, 0, cx, cz, dx, dz, 1], [bx, bz, 1, cx, cz, dx, dz, 1], [cx, cz, 0, ax, az, bx, bz, -1], [dx, dz, 1, ax, az, bx, bz, -1]]) {
      const t = nearestOn(px, pz, ox, oz, qx, qz), x = ox + t * (qx - ox) - px, z = oz + t * (qz - oz) - pz, far = hypot(x, z)
      if (far < best) { best = far; out = { far, nx: way * x / (far || 1), nz: way * z / (far || 1), x: px + x / 2, z: pz + z / 2 } }
    }
    return out
  }
  const pairs = []
  function renew() {
    for (const body of bodies) {
      Object.assign(body, { x: body.x0, z: body.z0, yaw: body.yaw0, vx: 0, vz: 0, whirls: 0, loose: false, free: false, still: 0, landed: false, wet: false })
      for (const { craft, at, yaw } of body.own) { craft.position.copy(at); craft.rotation.set(0, yaw, 0); craft.updateMatrix() }
    }
    printed.position.array.set(asPrinted.position)
    printed.normal.array.set(asPrinted.normal)
    for (const attribute of [printed.position, printed.normal]) {
      attribute.addUpdateRange(0, attribute.array.length)
      attribute.needsUpdate = true
    }
    last = false
  }
  bodies.forEach((a, i) => bodies.slice(i + 1).forEach(b => { if (a.below === b.below) pairs.push({ a, b, apart: min(a.round + b.round, between(a, b).far) }) }))

  let last = false, spare = 0, changed = false
  const jolt = new THREE.Vector3(), was = new THREE.Vector3()

  function slides(h) {
    for (const body of bodies) {
      if (body.free) continue
      const presses = max(-down.y, 0), pulls = hypot(down.x, down.z)
      if (!body.loose) {
        if (pulls <= body.holds * presses) continue
        body.loose = true
      }
      body.vx += down.x * h
      body.vz += down.z * h
      const pace = hypot(body.vx, body.vz), drag = min(DRAGS * presses * h, pace)
      if (pace) { body.vx -= drag * body.vx / pace; body.vz -= drag * body.vz / pace }
      body.whirls *= 1 - min(0.9 * h, 1)
    }
    for (const { a, b, apart } of pairs) {
      if (a.free || b.free || !a.loose && !b.loose || hypot(a.x - b.x, a.z - b.z) > a.reach + a.round + b.reach + b.round + 1) continue
      const { far, nx, nz, x, z } = between(a, b)
      if (far >= apart) continue
      const closes = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, much = max(0.6 * closes, 0) + min(2 * (apart - far), 0.5)
      if (closes > 0.3) a.loose = b.loose = true
      for (const [one, way] of [[a, -1], [b, 1]]) {
        if (!one.loose) continue
        one.vx += way * much * nx
        one.vz += way * much * nz
        const rx = x - one.x, rz = z - one.z
        one.whirls += clamp(way * much * (rz * nx - rx * nz) / (one.reach ** 2 + one.round ** 2), -0.15, 0.15)
      }
    }
    for (const body of bodies) {
      if (body.free || !body.loose) continue
      body.x += body.vx * h
      body.z += body.vz * h
      body.yaw += body.whirls * h
      if (body.below) {
        const over = body.z - clamp(body.z, body.z0 - ROOM_BELOW, body.z0 + ROOM_BELOW), on = body.x - clamp(body.x, body.x0 - ROOM_BELOW, body.x0 + ROOM_BELOW)
        if (over) { body.z -= over; body.vz = 0 }
        if (on) { body.x -= on; body.vx = 0 }
        continue
      }
      for (const side of [-1, 0, 1]) {
        const [x, z] = ends(body, side), px = clamp(x, ISLAND.aft, ISLAND.fore), pz = clamp(z, ISLAND.inner, ISLAND.outer)
        let ox = x - px, oz = z - pz, far = hypot(ox, oz)
        if (far >= body.round) continue
        if (!far) { ox = 0; oz = -1; far = -(z - ISLAND.inner) }
        const length = hypot(ox, oz), nx = ox / length, nz = oz / length, into = body.vx * nx + body.vz * nz
        body.x += nx * (body.round - far)
        body.z += nz * (body.round - far)
        if (into < 0) { body.vx -= 1.2 * into * nx; body.vz -= 1.2 * into * nz; body.whirls += clamp(side * 0.06 * into, -0.3, 0.3) }
      }
      const x = body.x + middleX(body), z = body.z + middleZ(body)
      if (abs(z) > edge(x, Math.sign(z)) || abs(x) > HALF || down.y > -0.5) letFall(body)
    }
  }

  /** from here on it is a thing of its own on the land */
  function letFall(body) {
    body.free = true
    back.setFromAxisAngle(UP, body.yaw)
    body.turn.copy(ashore).multiply(back)
    body.at.copy(v.copy(body.middle).applyQuaternion(back)).add(w.set(body.x, body.y, body.z)).applyMatrix4(toLand)
    body.going.set(body.vx, 0, body.vz).applyQuaternion(ashore).add(ship)
    body.turning.set(0, body.whirls, 0).applyQuaternion(ashore)
  }

  const yields = (body, r, way) => { inner.crossVectors(r, way).applyQuaternion(back).multiply(body.eases).applyQuaternion(body.turn); return 1 + way.dot(inner.cross(r)) }
  const shove = (body, r, way, much) => { body.going.addScaledVector(way, much); body.turning.add(inner.crossVectors(r, way).applyQuaternion(back).multiply(body.eases).applyQuaternion(body.turn).multiplyScalar(much)) }
  const speedAt = (body, r) => v.copy(body.turning).cross(r).add(body.going)

  function meets(body, r, deep, h) {
    speedAt(body, r)
    const into = v.dot(n), push = max((min(0.12 * max(deep - 0.03, 0) / h, PUSHED_OUT) - 1.1 * into) / yields(body, r, n), 0)
    if (!push) return 0
    shove(body, r, n, push)
    speedAt(body, r)
    v.addScaledVector(n, -v.dot(n))
    const slips = v.length()
    if (slips > 1e-4) { w.copy(v).divideScalar(slips); shove(body, r, w, -min(slips / yields(body, r, w), GRIPS * push)) }
    return -into
  }

  function falls(body, h, land, dropped) {
    if (body.still > 1.5) {
      const under = max(land.solid(body.at.x, body.at.z), land.brittle?.(body.at.x, body.at.z) ?? -Infinity)
      if (body.stoodOn - under < 0.15) return
      body.still = 0
    }
    back.copy(body.turn).invert()
    body.going.y -= G * h
    let many = 0
    for (const p of body.points) {
      arm.copy(p).applyQuaternion(body.turn)
      const x = body.at.x + arm.x, y = body.at.y + arm.y, z = body.at.z + arm.z, deep = land.surface(x, z) - y
      if (deep > 0) {
        shove(body, arm, UP, FLOATS * G * h * 2 * min(deep, 1) / body.points.length)
        land.flow(x, z, flow)
        speedAt(body, arm)
        v.x -= flow.x
        v.z -= flow.y
        shove(body, arm, w.copy(v), -min((0.8 + 0.5 * v.length()) * h, 0.5) / body.points.length)
        if (!body.wet) { body.wet = true; dropped(x, y + deep, z, -body.going.y, true) }
      }
    }
    const high = (x, z) => max(land.solid(x, z), land.brittle?.(x, z) ?? -Infinity)
    touching.length = 0
    let through = null
    for (const p of body.points) {
      arm.copy(p).applyQuaternion(body.turn)
      const x = body.at.x + arm.x, y = body.at.y + arm.y, z = body.at.z + arm.z, top = high(x, z)
      w.set(x, y, z).applyMatrix4(toShip)
      if (w.y < DECK && w.y > GALLERY && abs(w.x) < HALF && abs(w.z) < edge(w.x, Math.sign(w.z))) {
        const deep = DECK - w.y, aside = edge(w.x, Math.sign(w.z)) - abs(w.z)
        touching.push({ r: arm.clone(), n: (deep < aside ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, Math.sign(w.z))).applyQuaternion(ashore), deep: min(deep, aside), aboard: true })
      }
      if (y >= top) continue
      if (top > land.solid(x, z) + 0.3) {
        if (body.going.y < -BREAKS_ABOVE) { through = { x, y: top, z }; continue }
        if (top - y > WEDGED) continue
      }
      const e = 0.6, way = new THREE.Vector3((high(x - e, z) - high(x + e, z)) / (2 * e), 1, (high(x, z - e) - high(x, z + e)) / (2 * e)).normalize()
      touching.push({ r: arm.clone(), n: way, deep: (top - y) * way.y, x, y: top, z })
      many++
    }
    for (let round = 0; round < ROUNDS; round++) for (const { r, n: way, deep, aboard, x, y, z } of touching) {
      n.copy(way)
      if (aboard) body.going.sub(ship)
      const hit = meets(body, r, deep, h)
      if (aboard) { body.going.add(ship); continue }
      if (!body.landed && hit > 2.5) { body.landed = true; dropped(x, y, z, hit, false) }
    }
    if (through) {
      if (!body.landed) { body.landed = true; dropped(through.x, through.y, through.z, -body.going.y, false) }
      body.going.y = min(body.going.y + (body.light ? LIGHT_HELD_BACK : HELD_BACK) * h, -0.9 * BREAKS_ABOVE)
      body.going.x *= 1 - 2.5 * h
      body.going.z *= 1 - 2.5 * h
      body.turning.multiplyScalar(1 - 2 * h)
      body.pressedFor += h
      if (body.pressedFor > PRESSED_EVERY || body.going.y > -BREAKS_ABOVE) {
        body.pressedFor = 0
        land.press?.(body, 1)
      }
    }
    body.turning.multiplyScalar(1 - (many ? 1.6 : 0.1) * h).clampLength(0, 5)
    body.going.clampLength(0, 45)
    body.at.addScaledVector(body.going, h)
    spin.set(body.turning.x * h / 2, body.turning.y * h / 2, body.turning.z * h / 2, 0).multiply(body.turn)
    body.turn.set(body.turn.x + spin.x, body.turn.y + spin.y, body.turn.z + spin.z, body.turn.w + spin.w).normalize()
    body.still = many && body.going.length() + 2 * body.turning.length() < 0.5 ? body.still + h : 0
    body.stoodOn = max(land.solid(body.at.x, body.at.z), land.brittle?.(body.at.x, body.at.z) ?? -Infinity)
  }

  const LUMPS = [-0.62, 0, 0.62], other = new THREE.Vector3(), otherArm = new THREE.Vector3(), gap = new THREE.Vector3()
  /** whatever has fallen off her lies on what fell before it and not in it */
  function jostle() {
    for (let i = 0; i < bodies.length; i++) for (let k = i + 1; k < bodies.length; k++) {
      const a = bodies[i], b = bodies[k]
      if (!a.free || !b.free || a.still > 1.5 && b.still > 1.5 || a.at.distanceTo(b.at) > a.half.x + b.half.x) continue
      const near = 0.85 * (a.half.y + b.half.y)
      for (const s of LUMPS) for (const t of LUMPS) {
        arm.set(s * a.half.x, 0, 0).applyQuaternion(a.turn)
        otherArm.set(t * b.half.x, 0, 0).applyQuaternion(b.turn)
        gap.copy(b.at).add(otherArm).sub(a.at).sub(arm)
        const far = gap.length()
        if (far >= near || !far) continue
        n.copy(gap).divideScalar(far)
        const closes = speedAt(a, arm).dot(n) - other.copy(b.turning).cross(otherArm).add(b.going).dot(n), much = 0.5 * max(closes + min(1.5 * (near - far), 1.5), 0), heavier = a.light === b.light ? 1 : a.light ? 0.25 : 1.75
        if (!much) continue
        back.copy(a.turn).invert()
        shove(a, arm, n, -0.5 * much * (2 - heavier))
        back.copy(b.turn).invert()
        shove(b, otherArm, n, 0.5 * much * heavier)
        a.still = b.still = 0
      }
    }
  }

  /** the numbers painted on it go where it goes */
  function carryMarks({ craft, prints, began }) {
    moved.copy(craft.matrix).multiply(toShip.copy(began).invert())
    turned.setFromMatrix4(moved)
    for (const { first, count } of prints) {
      for (let i = first; i < first + count; i++) {
        v.fromArray(asPrinted.position, 3 * i).applyMatrix4(moved).toArray(printed.position.array, 3 * i)
        v.fromArray(asPrinted.normal, 3 * i).applyMatrix3(turned).toArray(printed.normal.array, 3 * i)
      }
      for (const attribute of [printed.position, printed.normal]) attribute.addUpdateRange(3 * first, 3 * count)
    }
    changed = true
  }

  return {
    bodies, renew,
    /** Moves everything on by `dt` while she lies as `misfit` does, at `here` on the land with the scene's own height at `zero`; `dropped` is told where anything strikes. */
    update(dt, { going, turning, at }, here, zero, land, dropped) {
      toLand.makeTranslation(here.x, zero, here.y).multiply(fleet.group.matrixWorld)
      ashore.setFromRotationMatrix(toLand)
      fromAshore.copy(ashore).invert()
      w.setFromMatrixPosition(toLand).sub(at)
      ship.copy(turning).cross(w).add(going)
      jolt.copy(ship).sub(last ? was : ship).divideScalar(max(dt, 1e-3)).clampLength(0, JOLT)
      was.copy(ship)
      last = true
      down.set(-jolt.x, -G - jolt.y, -jolt.z).applyQuaternion(fromAshore)
      toShip.copy(toLand).invert()
      for (spare = min(spare + dt, 0.07); spare >= STEP; spare -= STEP) {
        slides(STEP)
        for (const body of bodies) if (body.free) falls(body, STEP, land, dropped)
        jostle()
      }
      changed = false
      for (const body of bodies) {
        if (!body.loose) continue
        for (const own of body.own) {
          const { craft } = own
          if (body.free) {
            toShip.copy(toLand).invert()
            craft.quaternion.copy(fromAshore).multiply(body.turn)
            craft.position.copy(body.at).applyMatrix4(toShip).sub(v.copy(body.middle).applyQuaternion(craft.quaternion))
          } else {
            craft.position.set(body.x, body.y, body.z)
            craft.rotation.set(0, body.yaw, 0)
          }
          craft.updateMatrix()
          craft.updateMatrixWorld(true)
          if (own.prints.length) carryMarks(own)
        }
      }
      if (changed) printed.position.needsUpdate = printed.normal.needsUpdate = true
    },
  }
}
