import * as THREE from 'three'
import { FORE_BREAK, MASTS, POOP_BREAK, QUARTER_BREAK, STERN, breadth, deckAt } from './galleon-plan.js'
import { skin } from './galleon-skin.js'
import { pieces } from './raft-cargo.js'
import { rememberRest } from './raft-skin.js'
import { createTube } from './rope-tube.js'

const { clamp, damp } = THREE.MathUtils
const TURNS = 5, ROUND = 26, POINTS = TURNS * ROUND, THICK = 0.028, LINK = 2 * Math.PI * 0.264 / ROUND, LAID = 0.052, SLUMPS_FROM = 0.24, HOPS = 0.8
/** how far out and how high each turn of a stowed coil begins: three flat on the deck and the rest dropped on top of them */
const FLAKED = [[0.175, 0], [0.236, 0], [0.297, 0], [0.352, 0.012], [0.268, 0.050], [0.205, 0.052], [0.180, 0.054]]
const G = 9.81, STEP = 1 / 60, MOST_STEPS = 2, PASSES = 7, NEARLY = 0.16, GRIP = { dry: 0.42, wet: 0.27 }, FASTEST = 5, KEEPS_ITS_BEND = 5
const PLANKS = 0.055, FROM_THE_SIDE = 0.24, STILL = 0.02, SETTLES = 1.2
const COIL_CORNERS = 5448, HANK_CORNERS = 648

const DECKS = [[-17.6, POOP_BREAK - 0.1], [POOP_BREAK + 0.1, QUARTER_BREAK - 0.1], [QUARTER_BREAK + 0.1, FORE_BREAK - 0.1], [FORE_BREAK + 0.1, 15.6]]
const both = (x, z, long, wide, top) => [-1, 1].map(side => ({ x, z: side * z, long, wide, top }))
const IN_THE_WAY = [
  ...Object.values(MASTS).flatMap(({ x }) => [{ x, z: 0, long: 0.42, wide: 0.42, top: 9 }, ...both(x + 0.62, 0.62, 0.07, 0.07, 9)]),
  { x: 13, z: 0, long: 0.48, wide: 0.48, top: 9 }, { x: -8.33, z: 0, long: 0.6, wide: 0.35, top: 9 }, { x: -7.35, z: 0, long: 0.28, wide: 0.54, top: 9 },
  { x: 6.2, z: 0, long: 1.09, wide: 0.99, top: 0.30 }, { x: 3.4, z: 0, long: 1.24, wide: 1.09, top: 0.30 }, { x: -2.4, z: 0, long: 0.74, wide: 0.99, top: 0.30 },
  { x: -10.3, z: 2.1, long: 0.4, wide: 0.52, top: 9 }, { x: -10.4, z: -2.15, long: 0.4, wide: 0.52, top: 9 }, ...both(8.95, 0.42, 0.09, 0.09, 9),
  ...[[7.55, -3.0], [7.55, 3.05], [7.0, -3.35], [-4.05, -3.75], [-4.05, 3.72], [-3.45, 3.95]].map(([x, z]) => ({ x, z, long: 0.24, wide: 0.24, top: 9 })),
  ...[6.3, 3.6, -2.6].flatMap(x => both(x, breadth(x, deckAt(x) + 0.6) - 0.95, 0.36, 0.80, 9)),
  ...both(QUARTER_BREAK + 1, 2.55, 1, 0.42, 9), ...both(POOP_BREAK + 1, 2.35, 1, 0.42, 9), ...both(FORE_BREAK - 0.95, 2.45, 0.95, 0.42, 9),
]

function lift(part, corners) {
  const { geometry } = part, places = new Map(), index = corners.map(corner => places.get(corner) ?? places.set(corner, places.size).get(corner)), own = new THREE.BufferGeometry(), at = new THREE.Vector3(), turned = new THREE.Matrix3().getNormalMatrix(part.matrixWorld)
  const rest = new Float32Array(3 * places.size), normal = new Float32Array(3 * places.size), light = new Float32Array(2 * places.size), strand = new Float32Array(4 * places.size)
  for (const [corner, i] of places) {
    at.fromBufferAttribute(geometry.attributes.rest, corner).toArray(rest, 3 * i)
    at.fromBufferAttribute(geometry.attributes.normal, corner).applyMatrix3(turned).normalize().toArray(normal, 3 * i)
    light.set([geometry.attributes.uv1.getX(corner), geometry.attributes.uv1.getY(corner)], 2 * i)
    for (let k = 0; k < 4; k++) strand[4 * i + k] = geometry.attributes.strand.getComponent(corner, k)
  }
  for (const [name, array, size] of [['position', rest.slice(), 3], ['normal', normal, 3], ['rest', rest, 3], ['uv1', light, 2], ['strand', strand, 4]]) own.setAttribute(name, new THREE.BufferAttribute(array, size))
  own.setIndex(index)
  return { geometry: own, places }
}

function createCoil(part, { corners, x, z }, material, model, flow) {
  const { rest, uv1 } = part.geometry.attributes, top = corners.reduce((best, corner) => rest.getY(corner) > rest.getY(best) ? corner : best)
  const at = Array.from({ length: POINTS }, () => new THREE.Vector3()), was = at.map(() => new THREE.Vector3()), going = at.map(() => new THREE.Vector3()), touching = new Uint8Array(POINTS)
  const decks = new Float32Array(POINTS), sides = new Float32Array(POINTS), floors = new Float32Array(POINTS), nearby = new Uint8Array(POINTS), spots = new Float32Array(2 * POINTS), crossings = []
  const { mesh, draw } = createTube(at, material, { link: LINK, thick: THICK, lit: [uv1.getX(top), uv1.getY(top)], lay: (along, turn) => [along, turn / 9, 0], smooth: 2, sides: 10, pointed: true })
  mesh.geometry.setAttribute('strand', new THREE.Float32BufferAttribute(Array.from({ length: mesh.geometry.attributes.uv.count }, (_, i) => { const a = 2 * Math.PI * mesh.geometry.attributes.uv.getX(i); return [mesh.geometry.attributes.uv.getY(i), THICK * Math.cos(a), THICK * Math.sin(a), THICK] }).flat(), 4))
  const [aft, fore] = DECKS.find(([from, to]) => x > from && x < to), around = IN_THE_WAY.filter(o => o.x + o.long > aft && o.x - o.long < fore)
  let awake = false, quiet = 0
  model.add(mesh)

  const water = p => {
    const c = Math.round((p.x - STERN - flow.start) / flow.cell), r = Math.round(p.z / flow.cell + (flow.rows - 1) / 2)
    return c < 0 || r < 0 || c >= flow.columns || r >= flow.rows ? -1 : r * flow.columns + c
  }

  function link(a, b, wanted, give, onlyApart) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, long = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (long < 1e-6 || onlyApart && long > wanted) return
    const share = give * (long - wanted) / long / 2
    a.x += dx * share; a.y += dy * share; a.z += dz * share
    b.x -= dx * share; b.y -= dy * share; b.z -= dz * share
  }

  function survey() {
    crossings.length = 0
    for (let i = 0; i < POINTS; i++) {
      const p = at[i]
      decks[i] = deckAt(p.x) + PLANKS
      sides[i] = Math.max(breadth(p.x, decks[i] + 0.3) - FROM_THE_SIDE - THICK, 0.05)
      nearby[i] = around.some(o => Math.abs(p.x - o.x) < o.long + 0.12 && Math.abs(p.z - o.z) < o.wide + 0.12) ? 1 : 0
      spots[2 * i] = p.x
      spots[2 * i + 1] = p.z
    }
    for (let i = 3; i < POINTS; i++) for (let j = 0, x = spots[2 * i], z = spots[2 * i + 1]; j < i - 2; j++) {
      const dx = x - spots[2 * j], dz = z - spots[2 * j + 1]
      if (dx * dx + dz * dz < NEARLY * NEARLY) crossings.push(i, j)
    }
  }

  function settle() {
    for (let i = 0; i < POINTS; i++) {
      const p = at[i]
      p.x = clamp(p.x, aft + THICK, fore - THICK)
      p.z = clamp(p.z, -sides[i], sides[i])
      floors[i] = decks[i] + THICK
      if (!nearby[i]) continue
      for (const o of around) {
        const dx = p.x - o.x, dz = p.z - o.z, inX = o.long + THICK - Math.abs(dx), inZ = o.wide + THICK - Math.abs(dz)
        if (inX <= 0 || inZ <= 0) continue
        if (p.y > decks[i] + o.top - 0.05) floors[i] = Math.max(floors[i], decks[i] + o.top + THICK)
        else if (inX < inZ) p.x += Math.sign(dx) * inX
        else p.z += Math.sign(dz) * inZ
      }
    }
    for (let k = 0; k < crossings.length; k += 2) {
      const i = crossings[k], p = at[i], q = at[crossings[k + 1]], dx = p.x - q.x, dz = p.z - q.z, near = dx * dx + dz * dz
      if (near < LAID * LAID) floors[i] = Math.max(floors[i], Math.min(q.y, p.y + LAID, decks[i] + SLUMPS_FROM) + Math.sqrt(LAID * LAID - near))
    }
    for (let i = 0; i < POINTS; i++) if (at[i].y <= floors[i]) {
      at[i].y = floors[i]
      touching[i] = 1
    }
  }

  function advance(dt, pull, grip) {
    const down = Math.max(-pull.y, 0)
    touching.fill(0)
    for (let i = 0; i < POINTS; i++) {
      const p = at[i], v = going[i], cell = water(p), deep = cell < 0 ? 0 : flow.depth[cell]
      was[i].copy(p)
      v.addScaledVector(pull, dt)
      if (deep > 0.015) {
        const held = 1 - Math.exp(-7 * Math.min(deep / 0.10, 1) * dt)
        v.x += (clamp(flow.u[cell], -FASTEST, FASTEST) - v.x) * held
        v.z += (clamp(flow.v[cell], -FASTEST, FASTEST) - v.z) * held
      }
      p.addScaledVector(v, dt)
    }
    survey()
    for (let pass = 0; pass < PASSES; pass++) {
      for (let i = 0; i < POINTS - 1; i++) link(at[i], at[i + 1], LINK, 1, false)
      for (let i = 0; i < POINTS - KEEPS_ITS_BEND; i++) link(at[i], at[i + KEEPS_ITS_BEND], LINK * KEEPS_ITS_BEND * 0.72, 0.03, true)
      if (pass % 3 === 0) settle()
    }
    let fastest = 0
    for (let i = 0; i < POINTS; i++) {
      const v = going[i].subVectors(at[i], was[i]).divideScalar(dt).clampLength(0, FASTEST)
      v.y = Math.min(v.y, HOPS)
      if (touching[i]) {
        v.y = Math.min(v.y, 0)
        const along = Math.hypot(v.x, v.z), cell = water(at[i]), float = cell < 0 ? 0 : Math.min(flow.depth[cell] / 0.12, 1), kept = along > 0 ? Math.max(1 - grip * down * (1 - 0.7 * float) * dt / along, 0) : 0
        v.x *= kept
        v.z *= kept
        at[i].x = was[i].x + v.x * dt
        at[i].z = was[i].z + v.z * dt
      }
      fastest = Math.max(fastest, v.x * v.x + v.z * v.z)
    }
    return Math.sqrt(fastest)
  }

  return {
    at, mesh, get awake() { return awake },
    stow() {
      let turned = 0
      at.forEach((p, i) => {
        const a = 2 * Math.PI * turned, k = Math.min(Math.floor(turned), FLAKED.length - 2), f = turned - k, [near, low] = FLAKED[k], [far, high] = FLAKED[k + 1], r = near + (far - near) * f + 0.008 * Math.sin(1.7 * a + x) + 0.006 * Math.sin(0.61 * a + 2 * z)
        p.set(x + r * Math.cos(a), deckAt(x + r * Math.cos(a)) + PLANKS + THICK + low + (high - low) * f, z - r * Math.sin(a))
        turned += LINK / (2 * Math.PI * r)
        going[i].set(0, 0, 0)
      })
      awake = false
      quiet = 0
      draw()
    },
    update(dt, pull, grip) {
      const cell = water(at[POINTS >> 1]), pushed = Math.hypot(pull.x, pull.z) > 0.8 * grip * Math.max(-pull.y, 0) || cell >= 0 && flow.depth[cell] > 0.03
      if (pushed) {
        awake = true
        quiet = 0
      }
      if (!awake) return
      const n = clamp(Math.ceil(dt / STEP), 1, MOST_STEPS), step = Math.min(dt / n, STEP * 1.5)
      let fastest = 0
      for (let i = 0; i < n; i++) fastest = advance(step, pull, grip)
      quiet = fastest < STILL ? quiet + dt : 0
      if (quiet > SETTLES) {
        awake = false
        for (const v of going) v.set(0, 0, 0)
      }
      draw()
    },
  }
}

/** the hanks on the belaying pins, each hanging from its pin and trailing its lower end behind it */
function createHanks(part, rings, material, model) {
  const { geometry, places } = lift(part, rings.flatMap(({ corners }) => corners)), { position, normal, rest } = geometry.attributes, still = normal.array.slice(), hanks = []
  for (const { corners, x, z } of rings) {
    let hank = hanks.find(h => Math.hypot(h.x - x, h.z - z) < 0.06)
    if (!hank) hanks.push(hank = { x, z, top: -Infinity, low: Infinity, period: 1 + 0.25 * Math.sin(7 * hanks.length), tilt: [0, 0], speed: [0, 0], lag: [0, 0], corners: [] })
    for (const corner of new Set(corners)) {
      const i = places.get(corner), y = rest.getY(i)
      hank.corners.push(3 * i)
      hank.top = Math.max(hank.top, y)
      hank.low = Math.min(hank.low, y)
    }
  }
  for (const hank of hanks) hank.onRail = Math.abs(hank.z) > 2 ? Math.sign(hank.z) : 0
  const mesh = new THREE.Mesh(geometry, material)
  Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
  model.add(mesh)

  function hang(hank, dt, pull) {
    const wanted = [pull.x, pull.z].map(v => clamp(Math.atan2(v, Math.max(-pull.y, 2)), -1.1, 1.1)), long = 0.75 * (hank.top - hank.low)
    for (const k of [0, 1]) {
      hank.speed[k] += ((wanted[k] - hank.tilt[k]) * G / long / hank.period - 2.6 * hank.speed[k]) * dt
      hank.tilt[k] += hank.speed[k] * dt
    }
    const { onRail, tilt, speed } = hank, k = onRail ? 1 : 0, out = onRail || -1
    if (tilt[k] * out > 0) {
      tilt[k] = 0
      if (speed[k] * out > 0) speed[k] *= -0.2
    }
    for (const j of [0, 1]) hank.lag[j] = damp(hank.lag[j], clamp(-0.07 * speed[j], -0.35, 0.35), 9, dt)
  }

  return {
    hanks,
    still() { for (const hank of hanks) hank.tilt = [0, 0], hank.speed = [0, 0], hank.lag = [0, 0] },
    update(dt, pull) {
      const n = clamp(Math.ceil(dt * 90), 1, 4)
      for (const hank of hanks) for (let i = 0; i < n; i++) hang(hank, Math.min(dt / n, 0.017), pull)
      const { array: to } = position, { array: facing } = normal, { array: from } = rest
      for (const { x, z, top, low, tilt, lag, onRail, corners } of hanks) {
        const ca = Math.cos(tilt[0]), sa = Math.sin(tilt[0]), cb = Math.cos(tilt[1]), sb = Math.sin(tilt[1])
        const trailing = onRail ? [lag[0], onRail * Math.min(lag[1] * onRail, 0)] : [Math.max(lag[0], 0), lag[1]]
        for (const o of corners) {
          const down = top - from[o + 1], share = down / (top - low), a = trailing[0] * share, b = trailing[1] * share, c0 = ca - a * sa, s0 = sa + a * ca, c1 = cb - b * sb, s1 = sb + b * cb
          const dx = from[o] - x, dz = from[o + 2] - z, nx = still[o], ny = still[o + 1], nz = still[o + 2], y = dx * s0 - down * c0, up = ny * c0 + nx * s0
          to[o] = x + dx * c0 + down * s0
          to[o + 1] = top + y * c1 + dz * s1
          to[o + 2] = z + dz * c1 - y * s1
          facing[o] = nx * c0 - ny * s0
          facing[o + 1] = up * c1 + nz * s1
          facing[o + 2] = nz * c1 - up * s1
        }
      }
      position.needsUpdate = normal.needsUpdate = true
    },
  }
}

/** measures the pull felt by gear aboard, from the lie of the deck and the way it is thrown about */
function createPull(model, spot) {
  const pull = new THREE.Vector3(0, -G, 0), last = new THREE.Vector3(), pace = new THREE.Vector3(), jolt = new THREE.Vector3()
  let known = 0
  return {
    pull, forget() { known = 0 },
    feel(dt) {
      model.localToWorld(HERE.copy(spot))
      PACE.subVectors(HERE, last).divideScalar(dt)
      last.copy(HERE)
      if (known > 1) jolt.lerp(HERE.subVectors(PACE, pace).divideScalar(dt).clampLength(0, 7), 1 - Math.exp(-7 * dt))
      else jolt.set(0, 0, 0)
      pace.copy(PACE)
      known++
      return pull.set(-jolt.x, -G - jolt.y, -jolt.z).applyQuaternion(BACK)
    },
  }
}

export function createRopes(parts, model, flow) {
  const material = skin('rope', { moves: true }), coils = [], rings = []
  let hanks
  for (const part of parts) {
    rememberRest(part)
    const fixed = [], loops = []
    for (const piece of pieces(part)) {
      if (piece.corners.length === COIL_CORNERS) coils.push(createCoil(part, piece, material, model, flow))
      else if (piece.corners.length === HANK_CORNERS) loops.push(piece)
      else for (const corner of piece.corners) fixed.push(corner)
    }
    if (loops.length) hanks = createHanks(part, loops, material, model)
    part.geometry.setIndex(fixed)
    part.geometry.deleteAttribute('rest')
  }
  for (const coil of coils) coil.stow()
  const felt = coils.map(({ at }) => createPull(model, at[0].clone())), amidships = createPull(model, new THREE.Vector3(0, 5, 0))
  return {
    coils, hanks,
    stow() {
      for (const coil of coils) coil.stow()
      for (const one of [...felt, amidships]) one.forget()
      hanks.still()
    },
    update(dt, wet) {
      if (!(dt > 0)) return
      const grip = GRIP.dry + (GRIP.wet - GRIP.dry) * wet
      model.getWorldQuaternion(BACK).invert()
      coils.forEach((coil, i) => coil.update(dt, felt[i].feel(dt), grip))
      hanks.update(dt, amidships.feel(dt))
    },
  }
}
const HERE = new THREE.Vector3(), PACE = new THREE.Vector3(), BACK = new THREE.Quaternion()
